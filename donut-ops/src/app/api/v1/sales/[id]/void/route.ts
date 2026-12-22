import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { changeStock } from "@/lib/stock";
import { audit } from "@/lib/audit";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("sales.void");
    const order = await prisma.saleOrder.findUnique({
      where: { id: params.id },
      include: { items: true },
    });
    if (!order) throw new ApiError("NOT_FOUND", "ไม่พบออเดอร์", 404);
    if (order.status === "VOID") throw new ApiError("VALIDATION", "ยกเลิกแล้ว");
    await prisma.$transaction(async (tx) => {
      for (const it of order.items) {
        await changeStock(
          tx,
          {
            outletId: order.outletId,
            itemType: "PRODUCT",
            productId: it.productId,
          },
          num(it.qty),
          {
            type: "ADJUST",
            refType: "VOID",
            refId: order.code,
            userId: user.id,
            note: "ยกเลิกขาย คืนสต๊อก",
          },
        );
      }
      await tx.saleOrder.update({
        where: { id: order.id },
        data: { status: "VOID" },
      });
    });
    await audit({
      userId: user.id,
      action: "VOID",
      entity: "saleOrder",
      entityId: order.code,
    });
    return ok({ voided: true });
  },
);
