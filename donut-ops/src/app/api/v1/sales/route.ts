import { lockShift } from "@/lib/shift";
import { documentCode } from "@/lib/document";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { consumeFefo } from "@/lib/fefo";
import { unitPrice } from "@/lib/pricing";
import { applyPromotions } from "@/lib/promo";
import { assertScope, resolveScopeFilter } from "@/lib/scope";
import { audit } from "@/lib/audit";

const schema = z.object({
  outletId: z.string(),
  expectedTotal: z.number().finite().nonnegative().optional(),
  requestId: z.string().uuid().optional(),
  shiftId: z.string().min(1).optional(),
  orderType: z.enum(["RETAIL", "WHOLESALE"]).default("RETAIL"),
  customerId: z.string().optional(),
  items: z
    .array(
      z.object({ productId: z.string(), qty: z.coerce.number().positive() }),
    )
    .min(1),
  discount: z.coerce.number().min(0).default(0),
  paymentMethod: z.enum(["CASH", "TRANSFER", "CARD"]).default("CASH"),
});

export const POST = handler(async (req: Request) => {
  const body0 = await req
    .clone()
    .json()
    .catch(() => ({}));
  const isWholesale = body0?.orderType === "WHOLESALE";
  const user = await requirePerm(
    isWholesale ? "wholesale.write" : "sales.write",
  );
  const body = schema.parse(await req.json());
  assertScope(user, body.outletId);
  if (body.requestId) {
    const existing = await prisma.saleOrder.findUnique({
      where: { requestId: body.requestId },
    });
    if (existing)
      throw new ApiError(
        "DUPLICATE",
        existing.cashierId === user.id && existing.outletId === body.outletId
          ? "บันทึกบิลแล้ว " + existing.code + " กรุณาตรวจสอบประวัติ"
          : "คำขอซ้ำ",
        409,
      );
  }
  if (!body.requestId || !body.shiftId || body.expectedTotal === undefined)
    throw new ApiError("CONFIRM_REQUIRED", "กรุณายืนยันยอดและกะก่อนขาย", 422);
  if (isWholesale && !body.customerId)
    throw new ApiError(
      "CUSTOMER_REQUIRED",
      "กรุณาเลือกลูกค้าก่อนขายส่ง",
      422,
    );
  if (isWholesale && user.roleName === "CASHIER" && body.discount > 0)
    throw new ApiError(
      "FORBIDDEN",
      "แคชเชียร์ไม่สามารถให้ส่วนลดขายส่งเองได้",
      403,
    );
  const result = await prisma.$transaction(async (tx) => {
    const shift = await tx.cashShift.findUnique({
      where: { openKey: body.outletId + ":" + user.id },
    });
    if (!shift)
      throw new ApiError(
        "SHIFT_REQUIRED",
        isWholesale ? "กรุณาเปิดกะก่อนขายส่ง" : "กรุณาเปิดกะก่อนขายหน้าร้าน",
        409,
      );
    if (body.shiftId && shift.id !== body.shiftId)
      throw new ApiError("SHIFT_CHANGED", "กะเปลี่ยนแล้ว กรุณาตรวจสอบใหม่", 409);
    await lockShift(tx, shift.id);

    if (isWholesale) {
      const customer = await tx.customer.findUnique({
        where: { id: body.customerId! },
        select: { id: true },
      });
      if (!customer) throw new ApiError("NOT_FOUND", "ไม่พบข้อมูลลูกค้า", 404);
    }

    const products = await tx.product.findMany({
      where: { id: { in: body.items.map((i) => i.productId) } },
    });
    const pmap: Record<string, any> = {};
    for (const p of products) pmap[p.id] = p;

    if (body.items.some((i) => !pmap[i.productId]?.active))
      throw new ApiError("NOT_FOUND", "ไม่พบสินค้าที่เปิดขาย", 404);
    const promoLines = body.items.map((i) => ({
      productId: i.productId,
      categoryId: pmap[i.productId]?.categoryId ?? "",
      qty: i.qty,
      unitPrice: unitPrice(pmap[i.productId], body.orderType),
    }));
    let subtotal = promoLines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
    let discount = body.discount;
    let promoApplied: string | null = null;

    if (body.orderType === "RETAIL") {
      const promos = await tx.promotion.findMany({ where: { active: true } });
      const res = applyPromotions(promoLines, promos as any);
      discount = res.discount;
      if (res.applied.length) promoApplied = res.applied.join(" · ");
    }
    discount = Math.min(discount, subtotal);
    const total = subtotal - discount;

    if (Math.round(total * 100) !== Math.round(body.expectedTotal! * 100))
      throw new ApiError(
        "PRICE_CHANGED",
        "ยอดเปลี่ยนแล้ว กรุณาตรวจสอบและยืนยันใหม่",
        409,
      );
    const code = await documentCode(isWholesale ? "WS" : "INV", tx);
    const orderItems: any[] = [];
    for (const it of body.items) {
      const p = pmap[it.productId];
      if (!p) throw new ApiError("NOT_FOUND", "ไม่พบสินค้า");
      const allocations = await consumeFefo(
        tx,
        { outletId: body.outletId, productId: p.id },
        it.qty,
        {
          type: "OUT",
          refType: "SALE",
          refId: code,
          userId: user.id,
          note: body.orderType,
        },
      );
      const up = unitPrice(p, body.orderType);
      orderItems.push({
        productId: p.id,
        qty: it.qty,
        unitPrice: up,
        lineTotal: up * it.qty,
        lotAllocations: allocations as any,
      });
    }
    await tx.saleOrder.create({
      data: {
        code,
        outletId: body.outletId,
        cashierId: user.id,
        shiftId: shift?.id,
        requestId: body.requestId,
        orderType: body.orderType,
        customerId:
          body.orderType === "WHOLESALE" ? (body.customerId ?? null) : null,
        subtotal,
        discount,
        total,
        paymentMethod: body.paymentMethod,
        status: "PAID",
        promoApplied,
        items: { create: orderItems },
      },
    });
    return { code, subtotal, discount, total, promoApplied };
  });
  const { code, subtotal, discount, total, promoApplied } = result;
  await audit({
    userId: user.id,
    action: "SALE",
    entity: "saleOrder",
    entityId: code,
    meta: {
      outletId: body.outletId,
      orderType: body.orderType,
      customerId: isWholesale ? body.customerId : undefined,
      discount,
    },
  });
  return ok(
    {
      code,
      orderType: body.orderType,
      subtotal,
      discount,
      total,
      promoApplied,
      status: "PAID",
      stockDeducted: true,
    },
    201,
  );
});

export const GET = handler(async (req: Request) => {
  const url = new URL(req.url);
  const orderType = url.searchParams.get("orderType") || undefined;
  // ดูใบขายส่งใช้ wholesale.read ได้ (บัญชี) · ที่เหลือใช้ sales.read
  const user = await requirePerm(
    orderType === "WHOLESALE" ? "wholesale.read" : "sales.read",
  );
  const outletId = url.searchParams.get("outletId") || undefined;
  const region = url.searchParams.get("region") || undefined;
  const where: any = await resolveScopeFilter(user, outletId, region);
  if (orderType)
    where.orderType = z.enum(["RETAIL", "WHOLESALE"]).parse(orderType);
  if (!user.permissions.includes("wholesale.read")) where.orderType = "RETAIL";
  if (user.roleName === "CASHIER") {
    where.cashierId = user.id;
    if (orderType !== "WHOLESALE") where.shift = { closedAt: null };
  }
  const rows = await prisma.saleOrder.findMany({
    where,
    include: {
      items: { include: { product: { select: { name: true } } } },
      outlet: { select: { name: true } },
      shift: { select: { closedAt: true } },
      customer: true,
      cashier: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      code: r.code,
      canVoid:
        user.permissions.includes("sales.void") &&
        r.status === "PAID" &&
        r.shift?.closedAt === null,
      outlet: r.outlet?.name,
      orderType: r.orderType,
      customer: r.customer?.name ?? null,
      cashier: r.cashier?.name,
      total: num(r.total),
      subtotal: num(r.subtotal),
      discount: num(r.discount),
      promoApplied: r.promoApplied,
      paymentMethod: r.paymentMethod,
      items: r.items.length,
      itemDetail: r.items.map((i) => ({
        name: i.product?.name,
        qty: num(i.qty),
        unitPrice: num(i.unitPrice),
      })),
      status: r.status,
      createdAt: r.createdAt.toISOString(),
    })),
  );
});
