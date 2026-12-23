import { lotBalances } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { outletFilter } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("stock.read");
  const url = new URL(req.url);
  const filter = outletFilter(
    user,
    url.searchParams.get("outletId") || undefined,
  );
  const rows = await prisma.stock.findMany({
    where: filter,
    include: {
      product: true,
      outlet: { select: { name: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
  // กฎ min/max ต่อสาขา×สินค้า ใช้ธง "ต่ำกว่าจุดเติม"
  const rules = await prisma.replenishmentRule.findMany({
    where: { active: true, ...filter },
    select: { outletId: true, productId: true, minQty: true },
  });
  const ruleMap = new Map(
    rules.map((r) => [`${r.outletId}:${r.productId}`, num(r.minQty)]),
  );
  // วันหมดอายุที่ใกล้ที่สุดของ lot ที่ยังมีของ
  const lots = await prisma.stockLot.findMany({
    where: { qty: { gt: 0 }, ...filter },
    select: { outletId: true, productId: true, expiryDate: true, qty: true },
    orderBy: { expiryDate: "asc" },
  });
  const balances = lotBalances(lots);
  const expiryMap = new Map<string, Date>();
  for (const l of lots) {
    const k = `${l.outletId}:${l.productId}`;
    if (!expiryMap.has(k)) expiryMap.set(k, l.expiryDate);
  }
  const data = rows.map((r) => {
    const k = `${r.outletId}:${r.productId}`;
    const { available, expired, expiring } = balances.get(k) ?? {
      available: 0,
      expired: 0,
      expiring: 0,
    };
    const min = ruleMap.get(k);
    const exp = expiryMap.get(k);
    return {
      id: r.id,
      outletId: r.outletId,
      outlet: r.outlet?.name,
      productId: r.productId,
      name: r.product?.name,
      sku: r.product?.sku,
      unit: "ชิ้น",
      qty: num(r.qty),
      available,
      expired,
      expiring,
      mismatch: Math.abs(num(r.qty) - available - expired) > 0.0001,
      reorder: min ?? null,
      cost:
        user.permissions.includes("cost.read") && r.product
          ? num(r.product.costPrice)
          : undefined,
      expiryDate: exp ? exp.toISOString().slice(0, 10) : null,
      low: min !== undefined ? available <= min : false,
    };
  });
  return ok(data);
});
