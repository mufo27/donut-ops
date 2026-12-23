import { mayApprovePurchase } from "@/lib/purchase";
import { notify } from "@/lib/notify";
import { documentCode } from "@/lib/document";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { outletFilter, assertScope } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("purchase.read");
  const url = new URL(req.url);
  const status = url.searchParams.get("status") || undefined;
  const filter = outletFilter(
    user,
    url.searchParams.get("outletId") || undefined,
  );
  const rows = await prisma.purchaseOrder.findMany({
    where: { ...(status ? { status: status as any } : {}), ...filter },
    include: {
      supplier: true,
      outlet: { select: { name: true, region: true, type: true } },
      items: { include: { product: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      code: r.code,
      supplier: r.supplier?.name,
      outlet: r.outlet?.name,
      status: r.status,
      canApprove: mayApprovePurchase(user, r),
      totalCost: num(r.totalCost),
      itemCount: r.items.length,
      createdAt: r.createdAt.toISOString(),
      receivedAt: r.receivedAt?.toISOString() ?? null,
    })),
  );
});

const schema = z.object({
  supplierId: z.string(),
  outletId: z.string(),
  items: z
    .array(
      z.object({
        productId: z.string(),
        qty: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0).optional(), // ไม่ระบุ = ราคาซื้อของซัพพลายเออร์รายนี้
      }),
    )
    .min(1),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("purchase.write");
  const body = schema.parse(await req.json());
  assertScope(user, body.outletId);
  const dc = await prisma.outlet.findUnique({ where: { id: body.outletId } });
  if (!dc || dc.type !== "DISTRIBUTION_CENTER")
    throw new ApiError("VALIDATION", "จัดซื้อได้เฉพาะศูนย์กระจายสินค้า (DC)", 422);

  // เติมราคาทุนจากราคาซื้อต่อสินค้าของซัพพลายเออร์ (ถ้าไม่ได้ส่งมา)
  const items: { productId: string; qty: number; unitCost: number }[] = [];
  for (const it of body.items) {
    let unitCost = it.unitCost;
    if (unitCost === undefined) {
      const sp = await prisma.supplierProduct.findUnique({
        where: {
          supplierId_productId: {
            supplierId: body.supplierId,
            productId: it.productId,
          },
        },
      });
      const p = await prisma.product.findUnique({
        where: { id: it.productId },
      });
      if (!p) throw new ApiError("NOT_FOUND", "ไม่พบสินค้า", 404);
      unitCost = sp ? num(sp.unitCost) : num(p.costPrice);
    }
    items.push({ productId: it.productId, qty: it.qty, unitCost });
  }
  const totalCost = items.reduce((s, i) => s + i.qty * i.unitCost, 0);
  const po = await prisma.purchaseOrder.create({
    data: {
      code: await documentCode("PO"),
      supplierId: body.supplierId,
      outletId: body.outletId,
      totalCost,
      createdBy: user.id,
      items: { create: items },
    },
  });
  await audit({
    userId: user.id,
    action: "CREATE",
    entity: "purchaseOrder",
    entityId: po.id,
    meta: { outletId: po.outletId },
  });
  await notify({
    outletId: po.outletId,
    roles: [dc.region?.trim() ? "NETWORK_MANAGER" : "HQ_ADMIN"],
    type: "PO_PENDING",
    title: "ใบสั่งซื้อรออนุมัติ " + po.code,
    refType: "PO",
    refId: po.id,
  });
  return ok(po, 201);
});
