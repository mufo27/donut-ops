import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { num, ApiError } from "@/lib/api";
import { dispatchOrder } from "@/lib/dispatch";
import { notifyDispatched } from "@/lib/notify";

export async function attachDrafts(
  tx: Prisma.TransactionClient,
  tripId: string,
  dcId: string,
  ids: string[],
) {
  if (!ids.length) return;
  const result = await tx.dispatchOrder.updateMany({
    where: { id: { in: ids }, tripId: null, status: "DRAFT", fromHubId: dcId },
    data: { tripId },
  });
  if (result.count !== ids.length)
    throw new ApiError(
      "IDEMPOTENT_CONFLICT",
      "ใบส่งเปลี่ยนสถานะหรือถูกผูกกับรอบอื่นแล้ว",
      409,
    );
}

// ออกรอบส่ง: ส่ง DO(DRAFT) ทุกรอบใน transaction เดียว — ใบใดสต๊อกไม่พอ ทั้งรอบไม่ออก
export async function departTrip(tripId: string, userId: string) {
  const trip = await prisma.deliveryTrip.findUnique({
    where: { id: tripId },
    include: { dispatches: { include: { items: true } } },
  });
  if (!trip) throw new ApiError("NOT_FOUND", "ไม่พบรอบส่ง", 404);
  if (trip.status !== "PLANNED")
    throw new ApiError(
      "IDEMPOTENT_CONFLICT",
      "ออกรอบได้เฉพาะรอบสถานะ PLANNED",
      409,
    );
  const drafts = trip.dispatches.filter((d) => d.status === "DRAFT");
  if (!drafts.length)
    throw new ApiError("VALIDATION", "รอบนี้ไม่มีใบส่งสถานะร่างให้ส่ง", 422);

  // pre-check: รวมความต้องการต่อสินค้าทุกใบ เทียบ lot ที่ใช้ได้ (หมดอายุก่อนออกก่อน)
  const need: Record<string, number> = {};
  for (const d of drafts)
    for (const it of d.items)
      need[it.productId] = (need[it.productId] || 0) + num(it.qty);
  const now = new Date();
  const available = await prisma.stockLot.groupBy({
    by: ["productId"],
    where: {
      outletId: trip.dcId,
      productId: { in: Object.keys(need) },
      qty: { gt: 0 },
      expiryDate: { gt: now },
    },
    _sum: { qty: true },
  });
  const totals = new Map(available.map((l) => [l.productId, num(l._sum.qty)]));
  for (const [productId, qty] of Object.entries(need)) {
    const usable = totals.get(productId) ?? 0;
    if (usable + 0.0001 < qty) {
      const p = await prisma.product.findUnique({ where: { id: productId } });
      throw new ApiError(
        "INSUFFICIENT_STOCK",
        `สต๊อก DC ไม่พอทั้งรอบ: ${p?.name ?? productId} ต้องใช้ ${qty} มีใช้ได้ ${usable}`,
        422,
      );
    }
  }

  // ส่งจริงใน tx เดียวทั้งรอบ (ใบใดล้มเหลว = rollback ทุกรอบ)
  await prisma.$transaction(async (tx) => {
    const claimed = await tx.deliveryTrip.updateMany({
      where: { id: tripId, status: "PLANNED" },
      data: { status: "DEPARTED" },
    });
    if (!claimed.count)
      throw new ApiError("IDEMPOTENT_CONFLICT", "รอบส่งถูกดำเนินการแล้ว", 409);
    const current = await tx.dispatchOrder.count({
      where: { tripId, status: "DRAFT" },
    });
    if (current !== drafts.length)
      throw new ApiError(
        "IDEMPOTENT_CONFLICT",
        "รายการใบส่งเปลี่ยนแล้ว กรุณาโหลดใหม่",
        409,
      );
    for (const d of drafts) {
      await dispatchOrder(tx, d, userId);
    }
    await tx.deliveryTrip.update({
      where: { id: tripId },
      data: { status: "DEPARTED", departedAt: new Date() },
    });
  });
  for (const d of drafts) {
    const totalQty = d.items.reduce((s, i) => s + num(i.qty), 0);
    await notifyDispatched(d.code, d.toOutletId, totalQty);
  }
  return { dispatched: drafts.length };
}

// จบรอบ: ทุกใบต้อง RECEIVED/CANCELLED แล้ว
export async function completeTrip(tripId: string, userId: string) {
  const trip = await prisma.deliveryTrip.findUnique({
    where: { id: tripId },
    include: { dispatches: { select: { status: true } } },
  });
  if (!trip) throw new ApiError("NOT_FOUND", "ไม่พบรอบส่ง", 404);
  if (trip.status !== "DEPARTED")
    throw new ApiError(
      "VALIDATION",
      "จบรอบได้เฉพาะรอบที่ออกไปแล้ว (DEPARTED)",
      422,
    );
  const pending = trip.dispatches.filter(
    (d) => d.status !== "RECEIVED" && d.status !== "CANCELLED",
  );
  if (pending.length)
    throw new ApiError(
      "VALIDATION",
      `ยังมี ${pending.length} ใบที่สาขาไม่ได้ตรวจรับ จบรอบไม่ได้`,
      422,
    );
  await prisma.deliveryTrip.update({
    where: { id: tripId, status: "DEPARTED" },
    data: { status: "COMPLETED", completedAt: new Date() },
  });
  return { completed: true };
}
