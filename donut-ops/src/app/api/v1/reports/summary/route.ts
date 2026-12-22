import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { cogsMap } from "@/lib/calc";
import { outletFilter } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  await requirePerm("report.read");
  const url = new URL(req.url);
  const from = url.searchParams.get("from")
    ? new Date(url.searchParams.get("from")!)
    : new Date(new Date().setHours(0, 0, 0, 0));
  const to = url.searchParams.get("to")
    ? new Date(url.searchParams.get("to")!)
    : new Date();
  const filter = outletFilter(
    await requirePerm("report.read"),
    url.searchParams.get("outletId") || undefined,
  );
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
      cogsTotal += num(it.qty) * (cogs[it.productId] || 0);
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
    include: { product: true, ingredient: true },
  });
  const wasteValue = wastes.reduce((s, w) => s + num(w.cost), 0);
  const wasteByProduct: Record<
    string,
    { name: string; qty: number; cost: number }
  > = {};
  for (const w of wastes) {
    const n = w.product?.name ?? w.ingredient?.name ?? "-";
    wasteByProduct[n] = wasteByProduct[n] || { name: n, qty: 0, cost: 0 };
    wasteByProduct[n].qty += num(w.qty);
    wasteByProduct[n].cost += num(w.cost);
  }
  const stockRows = await prisma.stock.findMany({
    where: { itemType: "INGREDIENT", ...filter },
    include: { ingredient: { include: { unit: true } } },
  });
  let inventoryValue = 0;
  const lim = Date.now() + 5 * 86400000;
  const expiring = stockRows
    .filter(
      (s) =>
        s.ingredient &&
        s.expiryDate &&
        s.expiryDate.getTime() <= lim &&
        num(s.qty) > 0,
    )
    .map((s) => ({
      name: s.ingredient!.name,
      unit: s.ingredient!.unit.name,
      qty: num(s.qty),
      expiryDate: s.expiryDate!.toISOString().slice(0, 10),
      daysLeft: Math.ceil((s.expiryDate!.getTime() - Date.now()) / 86400000),
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft);
  const lowStock = stockRows
    .filter(
      (s) =>
        s.ingredient &&
        num(s.qty) <= num(s.ingredient.reorderQty) &&
        num(s.qty) >= 0,
    )
    .map((s) => ({
      name: s.ingredient!.name,
      unit: s.ingredient!.unit.name,
      qty: num(s.qty),
      reorder: num(s.ingredient!.reorderQty),
    }));
  for (const s of stockRows)
    inventoryValue += num(s.qty) * num(s.ingredient?.costPerUnit);
  return ok({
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
  });
});

// Vercel: route นี้ aggregate ข้อมูลหลายพันแถว ให้มีเวลาสูงสุด 60 วินาที
export const maxDuration = 60;

