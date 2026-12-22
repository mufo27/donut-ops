import { Prisma } from "@prisma/client";
import { num, ApiError } from "@/lib/api";
import { changeStock } from "@/lib/stock";

type Tx = Prisma.TransactionClient;

// ส่งสินค้าจาก hub → hub Product OUT (TRANSFER_OUT)
export async function dispatchOrder(
  tx: Tx,
  doRec: {
    id: string;
    code: string;
    fromHubId: string;
    items: { productId: string; qty: any }[];
  },
  userId: string,
) {
  for (const it of doRec.items) {
    await changeStock(
      tx,
      {
        outletId: doRec.fromHubId,
        itemType: "PRODUCT",
        productId: it.productId,
      },
      -num(it.qty),
      {
        type: "TRANSFER_OUT",
        refType: "DO",
        refId: doRec.code,
        userId,
        note: `ส่งออกไปสาขา (${doRec.code})`,
      },
    );
  }
  await tx.dispatchOrder.update({
    where: { id: doRec.id },
    data: { status: "DISPATCHED", dispatchedAt: new Date(), dispatchedBy: userId },
  });
}

// สาขาตรวจรับ → outlet Product IN (TRANSFER_IN) + variance เป็น waste ของ hub
export async function receiveOrder(
  tx: Tx,
  doRec: {
    id: string;
    code: string;
    fromHubId: string;
    toOutletId: string;
    items: { productId: string; qty: any; qtyReceived: any }[];
  },
  userId: string,
) {
  const variance: any[] = [];
  for (const it of doRec.items) {
    const recv = num(it.qtyReceived);
    const sent = num(it.qty);
    await tx.dispatchOrderItem.updateMany({
      where: { dispatchId: doRec.id, productId: it.productId },
      data: { qtyReceived: recv },
    });
    if (recv > 0) {
      await changeStock(
        tx,
        {
          outletId: doRec.toOutletId,
          itemType: "PRODUCT",
          productId: it.productId,
        },
        recv,
        {
          type: "TRANSFER_IN",
          refType: "DO",
          refId: doRec.code,
          userId,
          note: `รับจาก ${doRec.code}`,
        },
      );
    }
    if (recv < sent) {
      const diff = sent - recv;
      const p = await tx.product.findUnique({ where: { id: it.productId } });
      const cost = num(p?.retailPrice) * 0.4 * diff;
      await tx.wasteLog.create({
        data: {
          outletId: doRec.fromHubId,
          itemType: "PRODUCT",
          productId: it.productId,
          qty: diff,
          cost,
          reason: "สูญเสียระหว่างขนส่ง",
          userId,
        },
      });
      variance.push({ productId: it.productId, diff: -diff });
    }
  }
  await tx.dispatchOrder.update({
    where: { id: doRec.id },
    data: { status: "RECEIVED", receivedAt: new Date(), receivedBy: userId },
  });
  return { variance };
}
