import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { addLot } from "@/lib/stock";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { scanStockAlerts } from "@/lib/notify";

const schema = z.object({
  items: z
    .array(
      z.object({
        itemId: z.string(),
        lotCode: z.string().min(1, "ต้องระบุเลขล็อต"),
        expiryDate: z.coerce.date(),
        qtyReceived: z.coerce.number().positive(),
      }),
    )
    .min(1),
});

// รับเข้าสินค้าสำเร็จเป็น lot: เลขล็อต + วันหมดอายุบังคับ, วันหมดอายุต้องเป็นอนาคต
export const POST = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("purchase.receive");
    const body = schema.parse(await req.json());
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: params.id },
      include: { items: true },
    });
    if (!po) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งซื้อ", 404);
    assertScope(user, po.outletId);
    if (po.status === "RECEIVED")
      throw new ApiError("IDEMPOTENT_CONFLICT", "รับของไปแล้ว รับซ้ำไม่ได้", 409);
    if (po.status !== "APPROVED")
      throw new ApiError("VALIDATION", "ต้องอนุมัติก่อนรับของ", 422);

    const byId = new Map(po.items.map((i) => [i.id, i]));
    const seen = new Set<string>();
    const now = new Date();
    for (const it of body.items) {
      const poItem = byId.get(it.itemId);
      if (!poItem) throw new ApiError("VALIDATION", "รายการไม่อยู่ในใบสั่งซื้อนี้", 422);
      if (seen.has(it.itemId))
        throw new ApiError("VALIDATION", "รายการซ้ำในคำขอรับเข้า", 422);
      seen.add(it.itemId);
      if (it.qtyReceived > num(poItem.qty) + 0.0001)
        throw new ApiError("VALIDATION", "รับจริงเกินจำนวนที่สั่ง", 422);
      if (it.expiryDate <= now)
        throw new ApiError("VALIDATION", "วันหมดอายุต้องเป็นวันในอนาคต", 422);
    }
    if (seen.size !== po.items.length)
      throw new ApiError("VALIDATION", "ต้องรับเข้าครบทุกรายการในใบสั่งซื้อ", 422);

    let lotsCreated = 0;
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.purchaseOrder.updateMany({
        where: { id: po.id, status: "APPROVED" },
        data: { status: "RECEIVED" },
      });
      if (!claimed.count)
        throw new ApiError("IDEMPOTENT_CONFLICT", "เอกสารถูกดำเนินการแล้ว", 409);
      for (const it of body.items) {
        const poItem = byId.get(it.itemId)!;
        const existing = await tx.stockLot.findUnique({
          where: {
            outletId_productId_lotCode: {
              outletId: po.outletId,
              productId: poItem.productId,
              lotCode: it.lotCode,
            },
          },
        });
        if (!existing) lotsCreated++;
        await addLot(
          tx,
          {
            outletId: po.outletId,
            productId: poItem.productId,
            lotCode: it.lotCode,
            expiryDate: it.expiryDate,
            qty: it.qtyReceived,
            unitCost: num(poItem.unitCost),
            sourceType: "PO",
            sourceId: po.id,
          },
          {
            type: "IN",
            refType: "PO",
            refId: po.code,
            userId: user.id,
            note: `รับจาก ${po.code} (ล็อต ${it.lotCode})`,
          },
        );
        await tx.purchaseOrderItem.update({
          where: { id: it.itemId },
          data: {
            lotCode: it.lotCode,
            expiryDate: it.expiryDate,
            qtyReceived: it.qtyReceived,
          },
        });
        // ราคาทุนอ้างอิงของสินค้า = ราคาซื้อล่าสุด
        await tx.product.update({
          where: { id: poItem.productId },
          data: { costPrice: poItem.unitCost },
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
      meta: { items: body.items.length, lotsCreated },
    });
    await scanStockAlerts();
    return ok({ status: "RECEIVED", lotsCreated, stockIn: true });
  },
);
