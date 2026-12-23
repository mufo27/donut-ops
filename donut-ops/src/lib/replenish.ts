import { documentCode } from "@/lib/document";
import { lotBalances, refill } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { num, ApiError } from "@/lib/api";
import { avgDailySoldByProducts } from "@/lib/forecast";

// คำแนะนำเติมสต๊อกต่อสาขา: suggestedQty = max(0, max − onHand − inbound)
// inbound = SR(PENDING) + DO(DRAFT/DISPATCHED) ที่ยังไม่ถึงร้าน
export async function replenishmentSuggestion(
  outletId: string,
  days = 7,
  horizon = 0,
) {
  const [rules, stocks, srItems, doItems, avg] = await Promise.all([
    prisma.replenishmentRule.findMany({
      where: { outletId, active: true },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            sku: true,
            active: true,
            packSize: true,
          },
        },
      },
    }),
    prisma.stockLot.findMany({ where: { outletId, qty: { gt: 0 } } }),
    prisma.stockRequestItem.findMany({
      where: { request: { outletId, status: "PENDING" } },
    }),
    prisma.dispatchOrderItem.findMany({
      where: {
        dispatch: {
          toOutletId: outletId,
          status: { in: ["DRAFT", "DISPATCHED"] },
        },
      },
    }),
    avgDailySoldByProducts(days, [outletId]),
  ]);

  const balances = lotBalances(stocks);
  const inboundMap: Record<string, number> = {};
  for (const it of [...srItems, ...doItems])
    inboundMap[it.productId] = (inboundMap[it.productId] || 0) + num(it.qty);

  return rules
    .filter((r) => r.product.active)
    .map((r) => {
      const balance = balances.get(outletId + ":" + r.productId);
      const onHand = balance?.available ?? 0;
      const inbound = inboundMap[r.productId] || 0;
      const suggestedQty = refill(
        num(r.minQty),
        num(r.maxQty),
        onHand,
        inbound,
        avg[r.productId] ?? 0,
        horizon,
        horizon ? r.product.packSize : 1,
      );
      return {
        ruleId: r.id,
        productId: r.productId,
        name: r.product.name,
        sku: r.product.sku,
        onHand,
        expired: balance?.expired ?? 0,
        expiring: balance?.expiring ?? 0,
        inbound,
        min: num(r.minQty),
        max: num(r.maxQty),
        avgDailySales: +(avg[r.productId] || 0).toFixed(2),
        belowMin: onHand + inbound < num(r.minQty),
        suggestedQty,
      };
    })
    .sort((a, b) => b.suggestedQty - a.suggestedQty);
}

// สร้าง SR(AUTO) จากรายการแนะนำ — ข้ามสินค้าที่มี SR ค้าง (PENDING) อยู่แล้ว กันสั่งซ้ำ
export async function generateAutoRequest(
  outletId: string,
  items: { productId: string; qty: number }[],
) {
  const outlet = await prisma.outlet.findUnique({ where: { id: outletId } });
  if (!outlet || !outlet.hubId)
    throw new ApiError("VALIDATION", "สาขานี้ยังไม่ได้ผูกศูนย์กระจายสินค้า", 422);

  const hubId = outlet.hubId;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Outlet" WHERE id = ${outletId} FOR UPDATE`;
    const pending = await tx.stockRequestItem.findMany({
      where: { request: { outletId, status: "PENDING" } },
      select: { productId: true },
    });
    const pendingSet = new Set(pending.map((p) => p.productId));
    const usable = items.filter((i) => {
      if (i.qty <= 0 || pendingSet.has(i.productId)) return false;
      pendingSet.add(i.productId);
      return true;
    });
    if (!usable.length)
      throw new ApiError(
        "NOTHING_TO_REPLENISH",
        "ไม่มีรายการที่ต้องเติม (จำนวนเป็น 0 หรือมีใบขอค้างอยู่แล้ว)",
        422,
      );

    const code = await documentCode("SR", tx);
    const sr = await tx.stockRequest.create({
      data: {
        code,
        outletId,
        hubId,
        status: "PENDING",
        source: "AUTO",
        createdBy: null,
        note: "ระบบร่างจากกฎเติมสต๊อก min/max",
        items: {
          create: usable.map((i) => ({ productId: i.productId, qty: i.qty })),
        },
      },
      include: { items: true },
    });
    return sr;
  });
}
