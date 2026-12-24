import { lockShift } from "@/lib/shift";
import { documentCode } from "@/lib/document";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { consumeFefo } from "@/lib/fefo";
import { priceOrder } from "@/lib/pricing";
import type { Prisma } from "@prisma/client";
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
  const input = await req.json().catch(() => null);
  const isWholesale = input?.orderType === "WHOLESALE";
  const user = await requirePerm(
    isWholesale ? "wholesale.write" : "sales.write",
  );
  const body = schema.parse(input);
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
  if (
    !isWholesale &&
    (!body.requestId || !body.shiftId || body.expectedTotal === undefined)
  )
    throw new ApiError("CONFIRM_REQUIRED", "กรุณายืนยันยอดและกะก่อนขาย", 422);
  const result = await prisma.$transaction(async (tx) => {
    const shift = isWholesale
      ? null
      : await tx.cashShift.findUnique({
          where: { openKey: body.outletId + ":" + user.id },
        });
    if (!isWholesale && !shift)
      throw new ApiError("SHIFT_REQUIRED", "กรุณาเปิดกะก่อนขายหน้าร้าน", 409);
    if (body.shiftId && shift?.id !== body.shiftId)
      throw new ApiError("SHIFT_CHANGED", "กะเปลี่ยนแล้ว กรุณาตรวจสอบใหม่", 409);
    if (shift) await lockShift(tx, shift.id);

    const products = await tx.product.findMany({
      where: { id: { in: body.items.map((i) => i.productId) } },
    });
    const promos = isWholesale
      ? []
      : await tx.promotion.findMany({ where: { active: true } });
    const { lines, subtotal, discount, total, applied } = priceOrder(
      body.items,
      products,
      body.orderType,
      promos,
      body.discount,
    );
    const promoApplied = applied.length ? applied.join(" · ") : null;

    if (
      !isWholesale &&
      Math.round(total * 100) !== Math.round(body.expectedTotal! * 100)
    )
      throw new ApiError(
        "PRICE_CHANGED",
        "ยอดเปลี่ยนแล้ว กรุณาตรวจสอบและยืนยันใหม่",
        409,
      );
    const code = await documentCode(isWholesale ? "WS" : "INV", tx);
    const orderItems: Prisma.SaleOrderItemUncheckedCreateWithoutOrderInput[] =
      [];
    for (const { productId, qty, unitPrice } of lines) {
      const allocations = await consumeFefo(
        tx,
        { outletId: body.outletId, productId },
        qty,
        {
          type: "OUT",
          refType: "SALE",
          refId: code,
          userId: user.id,
          note: body.orderType,
        },
      );
      orderItems.push({
        productId,
        qty,
        unitPrice,
        lineTotal: unitPrice * qty,
        lotAllocations: allocations,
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
    meta: { outletId: body.outletId },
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
  const where: Prisma.SaleOrderWhereInput = await resolveScopeFilter(
    user,
    outletId,
    region,
  );
  if (orderType)
    where.orderType = z.enum(["RETAIL", "WHOLESALE"]).parse(orderType);
  if (!user.permissions.includes("wholesale.read")) where.orderType = "RETAIL";
  if (user.roleName === "CASHIER") {
    where.cashierId = user.id;
    where.shift = { closedAt: null };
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
