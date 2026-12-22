import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { changeStock } from "@/lib/stock";
import { audit } from "@/lib/audit";
import { scanStockAlerts } from "@/lib/notify";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("purchase.receive");
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: params.id },
      include: { items: { include: { ingredient: true } } },
    });
    if (!po) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งซื้อ", 404);
    if (po.status === "RECEIVED")
      throw new ApiError("VALIDATION", "รับของไปแล้ว");
    if (po.status !== "APPROVED")
      throw new ApiError("VALIDATION", "ต้องอนุมัติก่อนรับของ");
    await prisma.$transaction(async (tx) => {
      for (const it of po.items) {
        const shelf = it.ingredient?.shelfLifeDays ?? 30;
        const expiry = new Date(Date.now() + shelf * 86400000);
        await changeStock(
          tx,
          {
            outletId: po.outletId,
            itemType: "INGREDIENT",
            ingredientId: it.ingredientId,
          },
          num(it.qty),
          {
            type: "IN",
            refType: "PO",
            refId: po.code,
            userId: user.id,
            expiryDate: expiry,
            note: `รับจาก ${po.code}`,
          },
        );
        if (it.ingredient)
          await tx.ingredient.update({
            where: { id: it.ingredientId },
            data: { costPerUnit: it.unitCost },
          });
      }
      await tx.purchaseOrder.update({
        where: { id: po.id },
        data: { status: "RECEIVED", receivedAt: new Date() },
      });
    });
    await audit({
      userId: user.id,
      action: "RECEIVE",
      entity: "purchaseOrder",
      entityId: po.id,
    });
    await scanStockAlerts();
    return ok({ received: true });
  },
);
