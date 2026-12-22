import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";

export const GET = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    await requirePerm("purchase.read");
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: params.id },
      include: {
        supplier: true,
        outlet: true,
        items: { include: { ingredient: { include: { unit: true } } } },
      },
    });
    if (!po) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งซื้อ", 404);
    return ok({
      ...po,
      totalCost: num(po.totalCost),
      items: po.items.map((i) => ({
        ...i,
        qty: num(i.qty),
        unitCost: num(i.unitCost),
      })),
    });
  },
);

export const PATCH = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    await requirePerm("purchase.write");
    const po = await prisma.purchaseOrder.update({
      where: { id: params.id },
      data: { status: "CANCELLED" },
    });
    return ok(po);
  },
);
