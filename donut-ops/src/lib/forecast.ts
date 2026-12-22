import { prisma } from "@/lib/prisma";
import { num } from "@/lib/api";

// outlets served by a hub (type != hub with hubId = hub, plus the hub itself)
async function servedOutlets(hubId: string): Promise<string[]> {
  const spokes = await prisma.outlet.findMany({
    where: { hubId },
    select: { id: true },
  });
  return [...spokes.map((s) => s.id), hubId];
}

async function avgDailySoldByProducts(days: number, outletIds?: string[]) {
  const from = new Date(Date.now() - days * 86400000);
  const items = await prisma.saleOrderItem.findMany({
    where: {
      order: {
        status: "PAID",
        createdAt: { gte: from },
        ...(outletIds ? { outletId: { in: outletIds } } : {}),
      },
    },
  });
  const map: Record<string, number> = {};
  for (const it of items)
    map[it.productId] = (map[it.productId] || 0) + num(it.qty);
  for (const k in map) map[k] = map[k] / days;
  return map;
}

export async function productionForecast(
  hubId: string | undefined,
  days = 7,
  buffer = 0.12,
) {
  const outletIds = hubId ? await servedOutlets(hubId) : undefined;
  const avg = await avgDailySoldByProducts(days, outletIds);
  // add pending dispatch demand (DRAFT/DISPATCHED not yet sold)
  const pend = await prisma.dispatchOrderItem.findMany({
    where: {
      dispatch: {
        status: { in: ["DRAFT", "DISPATCHED"] },
        ...(hubId ? { fromHubId: hubId } : {}),
      },
    },
  });
  const pendMap: Record<string, number> = {};
  for (const p of pend)
    pendMap[p.productId] = (pendMap[p.productId] || 0) + num(p.qty);

  const products = await prisma.product.findMany({ where: { active: true } });
  const out: any[] = [];
  for (const p of products) {
    const base = avg[p.id] || 0;
    const suggested = Math.ceil(
      (base + (pendMap[p.id] || 0) / days) * (1 + buffer),
    );
    if (suggested <= 0) continue;
    out.push({
      productId: p.id,
      name: p.name,
      avgDailySold: +base.toFixed(2),
      pendingDispatch: +(pendMap[p.id] || 0).toFixed(0),
      suggestedQty: suggested,
      basisDays: days,
      reason: `avg ${days} วัน ${base.toFixed(1)} + คำขอส่งค้าง ${(pendMap[p.id] || 0).toFixed(0)}`,
    });
  }
  return out.sort((a, b) => b.suggestedQty - a.suggestedQty);
}

export async function purchaseSuggestion(hubId: string | undefined, days = 7) {
  const fc = await productionForecast(hubId, days);
  const needByIng: Record<string, number> = {};
  for (const f of fc) {
    const recipe = await prisma.recipeItem.findMany({
      where: { productId: f.productId },
    });
    for (const r of recipe)
      needByIng[r.ingredientId] =
        (needByIng[r.ingredientId] || 0) + f.suggestedQty * num(r.quantity);
  }
  const ids = Object.keys(needByIng);
  if (!ids.length) return [];
  const [ingredients, stocks] = await Promise.all([
    prisma.ingredient.findMany({
      where: { id: { in: ids } },
      include: { unit: true },
    }),
    prisma.stock.findMany({
      where: {
        itemType: "INGREDIENT",
        ingredientId: { in: ids },
        ...(hubId ? { outletId: hubId } : {}),
      },
    }),
  ]);
  const stockMap: Record<string, number> = {};
  for (const s of stocks)
    if (s.ingredientId)
      stockMap[s.ingredientId] = (stockMap[s.ingredientId] || 0) + num(s.qty);
  return ingredients
    .map((ing) => {
      const need = needByIng[ing.id] || 0;
      const onHand = stockMap[ing.id] || 0;
      return {
        ingredientId: ing.id,
        name: ing.name,
        unit: ing.unit.name,
        need: +need.toFixed(2),
        onHand: +onHand.toFixed(2),
        suggestQty: Math.ceil(Math.max(0, need - onHand)),
        reason: `ต้องผลิตตาม forecast ${days} วัน`,
      };
    })
    .filter((x) => x.suggestQty > 0)
    .sort((a, b) => b.suggestQty - a.suggestQty);
}
