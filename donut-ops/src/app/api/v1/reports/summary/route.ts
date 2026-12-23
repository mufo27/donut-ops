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
  const filter = await resolveScopeFilter(
    user,
    url.searchParams.get("outletId") || undefined,
    url.searchParams.get("region") || undefined,
  );
  const hasFinance = user.permissions.includes("finance.read");
  const cacheKey = buildCacheKey({
    resource: "reports:summary",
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
    const orders = await prisma.saleOrder.findMany({
      where: { status: "PAID", createdAt: { gte: from, lte: to }, ...filter },
      include: { items: { include: { product: true } } },
    });
    const cogs = await cogsMap();
    let revenue = 0,
      cogsTotal = 0;
    const byProduct: Record<
      string,
      { name: string; qty: number; revenue: number }
    > = {};
    const byHour: Record<number, number> = {};
    for (const o of orders) {
      revenue += num(o.total);
      for (const it of o.items) {
        cogsTotal += soldCost(it, cogs);
        const k = it.product.id;
        byProduct[k] = byProduct[k] || {
          name: it.product.name,
          qty: 0,
          revenue: 0,
        };
        byProduct[k].qty += num(it.qty);
        byProduct[k].revenue += num(it.lineTotal);
        const h = o.createdAt.getHours();
        byHour[h] = (byHour[h] || 0) + num(it.qty);
      }
    }
    const grossProfit = revenue - cogsTotal;
    const wastes = await prisma.wasteLog.findMany({
      where: { createdAt: { gte: from, lte: to }, ...filter },
      include: { product: true },
    });
    const wasteValue = wastes.reduce((s, w) => s + num(w.cost), 0);
    const wasteByProduct: Record<
      string,
      { name: string; qty: number; cost: number }
    > = {};
    for (const w of wastes) {
      const n = w.product?.name ?? "-";
      wasteByProduct[n] = wasteByProduct[n] || { name: n, qty: 0, cost: 0 };
      wasteByProduct[n].qty += num(w.qty);
      wasteByProduct[n].cost += num(w.cost);
    }
    // มูลค่าคงคลัง + ใกล้หมดอายุ: คิดจาก lot จริง (qty × unitCost)
    const lotRows = await prisma.stockLot.findMany({
      where: { qty: { gt: 0 }, ...filter },
      include: { product: { select: { name: true } } },
    });
    let inventoryValue = 0;
    const lim = Date.now() + 5 * 86400000;
    const expiring = lotRows
      .filter(
        (l) =>
          l.expiryDate.getTime() > Date.now() && l.expiryDate.getTime() <= lim,
      )
      .map((l) => ({
        name: l.product.name,
        lotCode: l.lotCode,
        unit: "ชิ้น",
        qty: num(l.qty),
        expiryDate: l.expiryDate.toISOString().slice(0, 10),
        daysLeft: Math.ceil((l.expiryDate.getTime() - Date.now()) / 86400000),
      }))
      .sort((a, b) => a.daysLeft - b.daysLeft);
    for (const l of lotRows) inventoryValue += num(l.qty) * num(l.unitCost);
    // ต่ำกว่าจุดเติม: เทียบกฎ min/max
    const rules = await prisma.replenishmentRule.findMany({
      where: { active: true, ...filter },
      include: { product: { select: { name: true } } },
    });
    const stockMap = new Map<string, number>();
    for (const lot of lotRows)
      if (lot.expiryDate.getTime() > Date.now()) {
        const key = lot.outletId + ":" + lot.productId;
        stockMap.set(key, (stockMap.get(key) ?? 0) + num(lot.qty));
      }
    const lowStock = rules
      .filter(
        (r) =>
          (stockMap.get(`${r.outletId}:${r.productId}`) ?? 0) <= num(r.minQty),
      )
      .map((r) => ({
        name: r.product.name,
        unit: "ชิ้น",
        qty: stockMap.get(`${r.outletId}:${r.productId}`) ?? 0,
        reorder: num(r.minQty),
      }));
    if (!hasFinance)
      return {
        revenue: +revenue.toFixed(2),
        orders: orders.length,
        lowStock,
        expiring,
        topProducts: Object.values(byProduct)
          .sort((a, b) => b.revenue - a.revenue)
          .slice(0, 6),
        peakHours: Object.entries(byHour)
          .map(([h, q]) => ({ hour: +h, qty: q }))
          .sort((a, b) => a.hour - b.hour),
      };
    return {
      revenue: +revenue.toFixed(2),
      cogs: +cogsTotal.toFixed(2),
      grossProfit: +grossProfit.toFixed(2),
      grossMarginPct: revenue ? +((grossProfit / revenue) * 100).toFixed(1) : 0,
      orders: orders.length,
      wasteValue: +wasteValue.toFixed(2),
      wastePct: revenue ? +((wasteValue / revenue) * 100).toFixed(1) : 0,
      inventoryValue: +inventoryValue.toFixed(2),
      topProducts: Object.values(byProduct)
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 6),
      peakHours: Object.entries(byHour)
        .map(([h, q]) => ({ hour: +h, qty: q }))
        .sort((a, b) => a.hour - b.hour),
      wasteByProduct: Object.values(wasteByProduct)
        .sort((a, b) => b.cost - a.cost)
        .slice(0, 6),
      expiring,
      lowStock,
    };
  });
  return okCached(data, status);
});

// Vercel: route นี้ aggregate ข้อมูลหลายพันแถว ให้มีเวลาสูงสุด 60 วินาที
export const maxDuration = 60;
