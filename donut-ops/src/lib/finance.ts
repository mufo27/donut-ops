import { prisma } from "@/lib/prisma";
import { soldCost, cogsMap } from "@/lib/calc";
import { resolveScopeFilter } from "@/lib/scope";
import type { Session } from "next-auth";
import { ApiError } from "@/lib/api";

export { thaiStart, thaiDate } from "@/lib/reportPeriod";
export async function financialRows(
  user: Session["user"],
  outletId: string | undefined,
  from: Date,
  to: Date,
  region?: string,
  orderType?: "RETAIL" | "WHOLESALE",
) {
  if (!user.permissions.includes("finance.read"))
    throw new ApiError("FORBIDDEN", "ไม่มีสิทธิ์ดูต้นทุน", 403);
  if (
    !Number.isFinite(from.getTime()) ||
    !Number.isFinite(to.getTime()) ||
    from > to
  )
    throw new ApiError("VALIDATION", "ช่วงวันที่ไม่ถูกต้อง", 422);
  const filter = await resolveScopeFilter(user, outletId, region);
  const range = { gte: from, lte: to };
  const [outlets, orders, waste, expenses, shifts, prices] = await Promise.all([
    prisma.outlet.findMany({
      where: { id: filter.outletId },
      select: { id: true, name: true, active: true, type: true, region: true },
      orderBy: { code: "asc" },
    }),
    prisma.saleOrder.findMany({
      where: { ...filter, createdAt: range, orderType },
      select: {
        outletId: true,
        total: true,
        status: true,
        paymentMethod: true,
        orderType: true,
        items: { select: { qty: true, productId: true, lotAllocations: true } },
      },
    }),
    prisma.wasteLog.groupBy({
      by: ["outletId"],
      where: { ...filter, createdAt: range },
      _sum: { cost: true },
    }),
    prisma.expense.groupBy({
      by: ["outletId"],
      where: { ...filter, date: range },
      _sum: { amount: true },
    }),
    user.permissions.includes("shift.read")
      ? prisma.cashShift.findMany({
          where: { ...filter, closedAt: range },
          select: { outletId: true, expected: true, counted: true },
        })
      : [],
    cogsMap(),
  ]);
  const activity = new Set(
    [...orders, ...waste, ...expenses, ...shifts].map((x) => x.outletId),
  );
  const rows = outlets
    .filter((o) => o.active || activity.has(o.id))
    .map((o) => ({
      id: o.id,
      name: o.name,
      active: o.active,
      region: o.region,
      paidOrders: 0,
      type: o.type,
      CASH: 0,
      TRANSFER: 0,
      CARD: 0,
      wholesale: 0,
      revenue: 0,
      voided: 0,
      cost: 0,
      waste: 0,
      expenses: 0,
      variance: user.permissions.includes("shift.read") ? 0 : null,
      profit: 0,
    }));
  const byId = new Map(rows.map((r) => [r.id, r]));
  for (const sale of orders) {
    const r = byId.get(sale.outletId)!;
    if (sale.status === "VOID") {
      r.voided += Number(sale.total);
      continue;
    }
    if (sale.status !== "PAID") continue;
    r.paidOrders++;
    r[sale.paymentMethod] += Number(sale.total);
    r.revenue += Number(sale.total);
    if (sale.orderType === "WHOLESALE") r.wholesale += Number(sale.total);
    for (const item of sale.items) r.cost += soldCost(item, prices);
  }
  for (const w of waste) byId.get(w.outletId)!.waste = Number(w._sum.cost);
  for (const e of expenses)
    byId.get(e.outletId)!.expenses = Number(e._sum.amount);
  for (const s of shifts) {
    const r = byId.get(s.outletId)!;
    r.variance = Number(r.variance) + Number(s.counted) - Number(s.expected);
  }
  for (const r of rows) r.profit = r.revenue - r.cost - r.waste - r.expenses;
  return rows.map((r) =>
    Object.fromEntries(
      Object.entries(r).map(([k, v]) => [
        k,
        typeof v === "number" ? Number(v.toFixed(2)) : v,
      ]),
    ),
  );
}
