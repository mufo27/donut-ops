import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";

export const GET = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("purchase.read");
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: params.id },
      include: {
        supplier: true,
        outlet: true,
        items: { include: { product: true } },
      },
    });
    if (!po) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งซื้อ", 404);
    assertScope(user, po.outletId);
    return ok({
      ...po,
      totalCost: num(po.totalCost),
      items: po.items.map((i) => ({
        ...i,
        qty: num(i.qty),
        unitCost: num(i.unitCost),
        qtyReceived: i.qtyReceived === null ? null : num(i.qtyReceived),
        expiryDate: i.expiryDate
          ? i.expiryDate.toISOString().slice(0, 10)
          : null,
      })),
    });
  },
);

export const PATCH = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("purchase.write");
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: params.id },
    });
    if (!po) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งซื้อ", 404);
    assertScope(user, po.outletId);
    if (po.status === "RECEIVED")
      throw new ApiError("IDEMPOTENT_CONFLICT", "รับของแล้ว ยกเลิกไม่ได้", 409);
    if (po.status === "CANCELLED")
      throw new ApiError("IDEMPOTENT_CONFLICT", "ยกเลิกไปแล้ว", 409);
    const updated = await prisma.purchaseOrder.update({
      where: { id: params.id, status: po.status },
      data: { status: "CANCELLED" },
    });
    await audit({
      userId: user.id,
      action: "CANCEL",
      entity: "purchaseOrder",
      entityId: po.id,
      meta: { outletId: po.outletId },
    });
    return ok(updated);
  },
);
