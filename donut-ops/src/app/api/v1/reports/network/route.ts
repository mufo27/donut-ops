import {
  buildCacheKey,
  getOrSetCache,
  okCached,
  timeBucket,
} from "@/lib/cache";
import { prisma } from "@/lib/prisma";
import { handler, requirePerm, num } from "@/lib/api";
import { cogsMap, soldCost } from "@/lib/calc";
import { resolveScopeFilter } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("report.read");
  const url = new URL(req.url);
  const from = url.searchParams.get("from")
    ? new Date(url.searchParams.get("from")!)
    : new Date(new Date().setHours(0, 0, 0, 0));
  const to = url.searchParams.get("to")
    ? new Date(url.searchParams.get("to")!)
    : new Date();

  const f = await resolveScopeFilter(
    user,
    url.searchParams.get("outletId") || undefined,
    url.searchParams.get("region") || undefined,
  );
  let ids: string[] | null;
  if (typeof f.outletId === "string") ids = [f.outletId];
  else if (f.outletId && (f.outletId as any).in) ids = (f.outletId as any).in;
  else ids = user.scopeOutlets;
  const ofilter = ids ? { outletId: { in: ids } } : {};
  const hasFinance = user.permissions.includes("finance.read");
  const cacheKey = buildCacheKey({
    resource: "reports:network",
    scope: user.scopeOutlets,
    perm: hasFinance ? "fin" : "nofin",
    params: {
      from: timeBucket(url.searchParams.get("from"), 60),
      to: timeBucket(url.searchParams.get("to"), 60),
      outletId: url.searchParams.get("outletId") || "",
      region: url.searchParams.get("region") || "",
    },
  });
  const { data, status } = await getOrSetCache(cacheKey, 60, async () => {
    const [outlets, orders, wastes, stock, rules, expLots] = await Promise.all([
      prisma.outlet.findMany({
        where: { active: true, ...(ids ? { id: { in: ids } } : {}) },
        include: { franchisee: true },
        orderBy: { code: "asc" },
      }),
      prisma.saleOrder.findMany({
        where: {
          status: "PAID",
          createdAt: { gte: from, lte: to },
          ...ofilter,
        },
        include: { items: true },
      }),
      prisma.wasteLog.findMany({
        where: { createdAt: { gte: from, lte: to }, ...ofilter },
      }),
      prisma.stockLot.groupBy({
        by: ["outletId", "productId"],
        where: { ...ofilter, expiryDate: { gt: new Date() }, qty: { gt: 0 } },
        _sum: { qty: true },
      }),
      prisma.replenishmentRule.findMany({
        where: { active: true, ...ofilter },
      }),
      prisma.stockLot.findMany({
        where: {
          qty: { gt: 0 },
          expiryDate: {
            gt: new Date(),
            lte: new Date(Date.now() + 5 * 86400000),
          },
          ...ofilter,
        },
        select: { outletId: true },
      }),
    ]);
    const cogs = await cogsMap();
    const agg: Record<
      string,
      {
        revenue: number;
        cogs: number;
        orders: number;
        retail: number;
        wholesale: number;
      }
    > = {};
    for (const o of orders) {
      const a = (agg[o.outletId] = agg[o.outletId] || {
        revenue: 0,
        cogs: 0,
        orders: 0,
        retail: 0,
        wholesale: 0,
      });
      a.revenue += num(o.total);
      a.orders += 1;
      if (o.orderType === "RETAIL") a.retail += num(o.total);
      else a.wholesale += num(o.total);
      for (const it of o.items) a.cogs += soldCost(it, cogs);
    }
    const wasteByOutlet: Record<string, number> = {};
    for (const w of wastes)
      wasteByOutlet[w.outletId] =
        (wasteByOutlet[w.outletId] || 0) + num(w.cost);
    const stockRisk: Record<string, number> = {};
    const stockMap = new Map(
      stock.map((s) => [`${s.outletId}:${s.productId}`, num(s._sum.qty)]),
    );
    for (const r of rules) {
      const qty = stockMap.get(`${r.outletId}:${r.productId}`) ?? 0;
      if (qty <= num(r.minQty))
        stockRisk[r.outletId] = (stockRisk[r.outletId] || 0) + 1;
    }
    const expiringByOutlet: Record<string, number> = {};
    for (const l of expLots)
      expiringByOutlet[l.outletId] = (expiringByOutlet[l.outletId] || 0) + 1;

    const rows = outlets.map((o) => {
      const a = agg[o.id] || {
        revenue: 0,
        cogs: 0,
        orders: 0,
        retail: 0,
        wholesale: 0,
      };
      const wasteValue = wasteByOutlet[o.id] || 0;
      const wastePct = a.revenue
        ? +((wasteValue / a.revenue) * 100).toFixed(1)
        : 0;
      const risk = stockRisk[o.id] || 0;
      const flag =
        wastePct > 7 ? "waste_high" : risk > 0 ? "stockout_risk" : "ok";
      return {
        id: o.id,
        name: o.name,
        type: o.type,
        franchisee: o.franchisee?.name ?? "บริษัท",
        revenue: +a.revenue.toFixed(2),
        orders: a.orders,
        retail: +a.retail.toFixed(2),
        wholesale: +a.wholesale.toFixed(2),
        grossProfit: +(a.revenue - a.cogs).toFixed(2),
        wastePct,
        stockoutRisk: risk,
        expiringLots: expiringByOutlet[o.id] || 0,
        flag,
      };
    });
    const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0);
    const totalRetail = rows.reduce((s, r) => s + r.retail, 0);
    const totalWholesale = rows.reduce((s, r) => s + r.wholesale, 0);
    const totalWaste = Object.values(wasteByOutlet).reduce((s, v) => s + v, 0);
    if (!hasFinance)
      return {
        totalRevenue: +totalRevenue.toFixed(2),
        outlets: rows.map(
          ({ grossProfit, wastePct, flag, ...outlet }) => outlet,
        ),
      };
    return {
      totalRevenue: +totalRevenue.toFixed(2),
      retailShare: totalRevenue ? +(totalRetail / totalRevenue).toFixed(3) : 0,
      wholesaleShare: totalRevenue
        ? +(totalWholesale / totalRevenue).toFixed(3)
        : 0,
      networkWastePct: totalRevenue
        ? +((totalWaste / totalRevenue) * 100).toFixed(1)
        : 0,
      outlets: rows,
    };
  });
  return okCached(data, status);
});

// Vercel: route นี้ aggregate ข้อมูลหลายพันแถว ให้มีเวลาสูงสุด 60 วินาที
export const maxDuration = 60;
