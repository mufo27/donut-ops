import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { cogsMap, soldCost } from "@/lib/calc";
import { outletFilter } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("executive.read");
  const url = new URL(req.url);
  const days = Math.max(1, Number(url.searchParams.get("days") || 30));
  const franchiseeParam = url.searchParams.get("franchiseeId") || "";
  const orderTypeParam = url.searchParams.get("orderType") || "";
  const orderTypeFilter: { orderType?: "RETAIL" | "WHOLESALE" } =
    orderTypeParam === "RETAIL" || orderTypeParam === "WHOLESALE"
      ? { orderType: orderTypeParam }
      : {};

  const to = new Date();
  const from = new Date(to.getTime() - days * 86400000);
  const now = new Date();

  const f = outletFilter(user, url.searchParams.get("outletId") || undefined);
  let ids: string[] | null;
  if (typeof f.outletId === "string") ids = [f.outletId];
  else if (f.outletId && (f.outletId as any).in) ids = (f.outletId as any).in;
  else ids = user.scopeOutlets;

  const outletWhere: any = {
    active: true,
    ...(ids ? { id: { in: ids } } : {}),
  };
  if (franchiseeParam === "COMPANY") outletWhere.franchiseeId = null;
  else if (franchiseeParam) outletWhere.franchiseeId = franchiseeParam;

  const allAccessible = await prisma.outlet.findMany({
    where: {
      active: true,
      type: { not: "DISTRIBUTION_CENTER" },
      ...(user.scopeOutlets ? { id: { in: user.scopeOutlets } } : {}),
    },
    include: { franchisee: true },
    orderBy: { code: "asc" },
  });
  const franchiseeMap = new Map<string, string>();
  for (const o of allAccessible) {
    if (o.franchiseeId && o.franchisee) {
      franchiseeMap.set(o.franchiseeId, o.franchisee.name);
    }
  }

  const targetOutlets = await prisma.outlet.findMany({
    where: outletWhere,
    select: { id: true },
  });
  const targetIds = targetOutlets.map((o) => o.id);
  const ofilter = targetIds.length
    ? { outletId: { in: targetIds } }
    : { outletId: { in: [] } };

  const [products, orders, stockLots, cogs] = await Promise.all([
    prisma.product.findMany({
      where: { active: true },
      include: { category: { select: { name: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.saleOrder.findMany({
      where: {
        status: "PAID",
        createdAt: { gte: from, lte: to },
        ...orderTypeFilter,
        ...ofilter,
      },
      include: { items: true },
    }),
    prisma.stockLot.groupBy({
      by: ["productId"],
      where: { qty: { gt: 0 }, expiryDate: { gt: now }, ...ofilter },
      _sum: { qty: true },
    }),
    cogsMap(),
  ]);

  const stockMap = new Map(
    stockLots.map((s) => [s.productId, num(s._sum.qty)]),
  );

  const agg = new Map<string, { qty: number; revenue: number; cogs: number }>();
  for (const o of orders) {
    const ratio = num(o.subtotal) > 0 ? num(o.total) / num(o.subtotal) : 0;
    for (const it of o.items) {
      const cur = agg.get(it.productId) ?? { qty: 0, revenue: 0, cogs: 0 };
      cur.qty += num(it.qty);
      cur.revenue += num(it.lineTotal) * ratio;
      cur.cogs += soldCost(it, cogs);
      agg.set(it.productId, cur);
    }
  }

  const rows = products.map((p) => {
    const a = agg.get(p.id) ?? { qty: 0, revenue: 0, cogs: 0 };
    const margin = a.revenue - a.cogs;
    const marginPct = a.revenue ? +((margin / a.revenue) * 100).toFixed(1) : 0;
    const onHand = stockMap.get(p.id) ?? 0;
    return {
      id: p.id,
      sku: p.sku,
      name: p.name,
      category: p.category.name,
      qty: +a.qty.toFixed(0),
      revenue: +a.revenue.toFixed(2),
      cogs: +a.cogs.toFixed(2),
      margin: +margin.toFixed(2),
      marginPct,
      onHand: +onHand.toFixed(0),
      stockValue: +(onHand * num(p.costPrice)).toFixed(2),
      isDeadStock: onHand > 0 && a.qty === 0,
    };
  });

  const sold = rows
    .filter((r) => r.qty > 0)
    .sort((a, b) => b.margin - a.margin);
  const lowMargin = [...sold]
    .filter((r) => r.revenue > 0)
    .sort((a, b) => a.marginPct - b.marginPct);
  const deadStock = rows
    .filter((r) => r.isDeadStock)
    .sort((a, b) => b.stockValue - a.stockValue);

  const totalRevenue = sold.reduce((s, r) => s + r.revenue, 0);
  const totalMargin = sold.reduce((s, r) => s + r.margin, 0);

  return ok({
    period: { from: from.toISOString(), to: to.toISOString(), days },
    filters: {
      franchisees: Array.from(franchiseeMap, ([id, name]) => ({ id, name })),
      stores: allAccessible.map((o) => ({
        id: o.id,
        name: o.name,
        franchiseeId: o.franchiseeId,
      })),
    },
    summary: {
      activeSkuCount: products.length,
      soldSkuCount: sold.length,
      deadStockCount: deadStock.length,
      deadStockValue: +deadStock
        .reduce((s, r) => s + r.stockValue, 0)
        .toFixed(2),
      avgMarginPct: totalRevenue
        ? +((totalMargin / totalRevenue) * 100).toFixed(1)
        : 0,
    },
    products: sold,
    lowMargin: lowMargin.slice(0, 10),
    deadStock,
  });
});

export const maxDuration = 60;
