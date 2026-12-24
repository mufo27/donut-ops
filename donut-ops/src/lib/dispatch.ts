import { Prisma } from "@prisma/client";
import { num, ApiError } from "@/lib/api";
import { addLot, type LotAllocation } from "@/lib/stock";
import { consumeFefo } from "@/lib/fefo";

type Tx = Prisma.TransactionClient;

// ส่งสินค้าจาก DC → หยิบแบบ FEFO → TRANSFER_OUT ตาม lot + เก็บ allocation ไว้ย้าย lot เดิมไปสาขา
export async function dispatchOrder(
  tx: Tx,
  doRec: {
    id: string;
    code: string;
    fromHubId: string;
    tripId: string | null;
    items: { id: string; productId: string; qty: Prisma.Decimal }[];
  },
  userId: string,
) {
  const claimed = await tx.dispatchOrder.updateMany({
    where: { id: doRec.id, status: "DRAFT", tripId: doRec.tripId },
    data: { status: "DISPATCHED" },
  });
  if (!claimed.count)
    throw new ApiError("IDEMPOTENT_CONFLICT", "สถานะใบส่งเปลี่ยนแล้ว", 409);
  for (const it of doRec.items) {
    const allocations = await consumeFefo(
      tx,
      { outletId: doRec.fromHubId, productId: it.productId },
      num(it.qty),
      {
        type: "TRANSFER_OUT",
        refType: "DO",
        refId: doRec.code,
        userId,
        note: `ส่งออกไปสาขา (${doRec.code})`,
      },
    );
    await tx.dispatchOrderItem.update({
      where: { id: it.id },
      data: { lotAllocations: allocations },
    });
  }
  await tx.dispatchOrder.update({
    where: { id: doRec.id },
    data: {
      status: "DISPATCHED",
      dispatchedAt: new Date(),
      dispatchedBy: userId,
    },
  });
}

// สาขาตรวจรับ → ได้ lot เดิม (lotCode/expiry/unitCost คงเดิม) ตามสัดส่วนที่รับจริง
// ส่วนต่าง (ส่ง > รับ) = WASTE ของ DC คิดต้นทุนตาม lot ที่หายไปจริง (ท้าย allocation)
export async function receiveOrder(
  tx: Tx,
  doRec: {
    id: string;
    code: string;
    fromHubId: string;
    toOutletId: string;
    items: {
      id: string;
      productId: string;
      qty: any;
      qtyReceived: any;
      lotAllocations: any;
    }[];
  },
  userId: string,
) {
  const claimed = await tx.dispatchOrder.updateMany({
    where: { id: doRec.id, status: "DISPATCHED" },
    data: { status: "RECEIVED" },
  });
  if (!claimed.count)
    throw new ApiError("IDEMPOTENT_CONFLICT", "สถานะใบส่งเปลี่ยนแล้ว", 409);
  const variance: { productId: string; diff: number }[] = [];
  for (const it of doRec.items) {
    const recv = num(it.qtyReceived);
    const sent = num(it.qty);
    if (recv < 0 || recv > sent + 0.0001)
      throw new ApiError(
        "VALIDATION",
        "จำนวนรับจริงต้องอยู่ระหว่าง 0 ถึงจำนวนส่ง",
        422,
      );
    const allocations: LotAllocation[] = Array.isArray(it.lotAllocations)
      ? it.lotAllocations
      : [];
    if (
      !allocations.length ||
      allocations.some((a) => !Number.isFinite(a?.qty) || a.qty <= 0) ||
      Math.abs(allocations.reduce((sum, a) => sum + a.qty, 0) - sent) > 0.0001
    )
      throw new ApiError(
        "LOT_CONFLICT",
        "ยอดล็อตไม่ตรงกับยอดส่ง กรุณาตรวจสอบใบส่ง",
        409,
      );
    await tx.dispatchOrderItem.update({
      where: { id: it.id },
      data: { qtyReceived: recv },
    });
    // ไล่รับจาก lot เก่าสุดก่อนตาม allocation ที่ส่งไป
    let remaining = recv;
    let lostCost = 0;
    for (const a of allocations) {
      const take = Math.min(a.qty, remaining);
      if (take > 0.0001) {
        await addLot(
          tx,
          {
            outletId: doRec.toOutletId,
            productId: it.productId,
            lotCode: a.lotCode,
            expiryDate: new Date(a.expiryDate),
            qty: take,
            unitCost: a.unitCost,
            sourceType: "TRANSFER",
            sourceId: doRec.id,
          },
          {
            type: "TRANSFER_IN",
            refType: "DO",
            refId: doRec.code,
            userId,
            note: `รับจาก ${doRec.code} (ล็อต ${a.lotCode})`,
          },
        );
      }
      lostCost += (a.qty - take) * a.unitCost;
      remaining -= take;
    }
    if (recv < sent - 0.0001) {
      const diff = sent - recv;
      await tx.wasteLog.create({
        data: {
          outletId: doRec.fromHubId,
          productId: it.productId,
          qty: diff,
          cost: lostCost,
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
