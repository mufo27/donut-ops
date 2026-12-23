import { prisma } from "@/lib/prisma";
import { num } from "@/lib/api";

// สาขาที่ DC นี้ดูแล (+ ตัว DC เอง เผื่อมีขายส่งที่ DC)
async function servedOutlets(dcId: string): Promise<string[]> {
  const spokes = await prisma.outlet.findMany({
    where: { hubId: dcId },
    select: { id: true },
  });
  return [...spokes.map((s) => s.id), dcId];
}

export async function avgDailySoldByProducts(
  days: number,
  outletIds?: string[],
) {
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

// แนะนำจัดซื้อที่ DC: ยอดขายเฉลี่ย × (leadDays + รอบทบทวน 7 วัน) + safety 12% − คงเหลือ DC − PO ค้าง
export async function purchaseSuggestion(dcId: string | undefined, days = 7) {
  const outletIds = dcId ? await servedOutlets(dcId) : undefined;
  const avg = await avgDailySoldByProducts(days, outletIds);

  const [products, stocks, openPoItems] = await Promise.all([
    prisma.product.findMany({
      where: { active: true },
      include: {
        supplierProducts: {
          where: { active: true },
          include: { supplier: true },
          orderBy: { unitCost: "asc" },
        },
      },
    }),
    prisma.stockLot.findMany({
      select: { qty: true, productId: true },
      where: {
        expiryDate: { gt: new Date() },
        qty: { gt: 0 },
        ...(dcId ? { outletId: dcId } : {}),
      },
    }),
    prisma.purchaseOrderItem.findMany({
      where: {
        po: {
          status: { in: ["DRAFT", "APPROVED"] },
          ...(dcId ? { outletId: dcId } : {}),
        },
      },
    }),
  ]);

  const stockMap: Record<string, number> = {};
  for (const s of stocks)
    stockMap[s.productId] = (stockMap[s.productId] || 0) + num(s.qty);
  const poMap: Record<string, number> = {};
  for (const p of openPoItems)
    poMap[p.productId] = (poMap[p.productId] || 0) + num(p.qty);

  const reviewDays = 7;
  const safety = 0.12;
  const out: any[] = [];
  for (const p of products) {
    const base = avg[p.id] || 0;
    if (base <= 0) continue;
    const best = p.supplierProducts[0];
    const leadDays = best?.supplier.leadDays ?? 2;
    const need = base * (leadDays + reviewDays) * (1 + safety);
    const onHand = stockMap[p.id] || 0;
    const openPo = poMap[p.id] || 0;
    const suggestQty = Math.ceil(Math.max(0, need - onHand - openPo));
    if (suggestQty <= 0) continue;
    out.push({
      productId: p.id,
      name: p.name,
      sku: p.sku,
      avgDailySold: +base.toFixed(2),
      leadDays,
      supplierId: best?.supplierId ?? null,
      supplierName: best?.supplier.name ?? null,
      unitCost: best ? num(best.unitCost) : num(p.costPrice),
      onHand: +onHand.toFixed(0),
      openPo: +openPo.toFixed(0),
      suggestQty,
      basisDays: days,
      reason: `ขายเฉลี่ย ${base.toFixed(1)}/วัน × (${leadDays}+${reviewDays} วัน) + เผื่อ 12% − คงเหลือ − PO ค้าง`,
    });
  }
  return out.sort((a, b) => b.suggestQty - a.suggestQty);
}
