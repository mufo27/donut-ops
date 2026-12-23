import type { Prisma } from "@prisma/client";
import { ApiError } from "@/lib/api";

export const shiftDetails = {
  entries: { orderBy: { createdAt: "desc" } },
  orders: {
    where: { status: "PAID" },
    select: { paymentMethod: true, total: true },
  },
} as const;

export function summarizeShift(
  shift: Prisma.CashShiftGetPayload<{ include: typeof shiftDetails }>,
) {
  const { orders, entries, ...details } = shift;
  const totals = { CASH: 0, TRANSFER: 0, CARD: 0 };
  for (const order of orders)
    totals[order.paymentMethod] += Math.round(Number(order.total) * 100);
  const movement = entries.reduce(
    (sum, e) => sum + Math.round(Number(e.amount) * 100),
    0,
  );
  const expected =
    (Math.round(Number(shift.opening) * 100) + movement + totals.CASH) / 100;
  return {
    ...details,
    entries,
    cash: totals.CASH / 100,
    transfer: totals.TRANSFER / 100,
    card: totals.CARD / 100,
    expected,
    variance:
      shift.counted === null
        ? null
        : Math.round((Number(shift.counted) - expected) * 100) / 100,
  };
}

export async function lockShift(tx: Prisma.TransactionClient, id: string) {
  const rows = await tx.$queryRaw<
    { id: string }[]
  >`SELECT id FROM "CashShift" WHERE id=${id} AND "closedAt" IS NULL FOR UPDATE`;
  if (!rows.length)
    throw new ApiError("SHIFT_CLOSED", "กะนี้ปิดแล้ว กรุณาตรวจสอบกะอีกครั้ง", 409);
}
