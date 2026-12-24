import { reportDays, reportPeriod } from "@/lib/reportPeriod";
import { lotBalances } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num, ApiError } from "@/lib/api";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("executive.read");
  const url = new URL(req.url);
  const days = reportDays(url.searchParams, 30);
  const dcIdParam = url.searchParams.get("dcId") || null;

  const { from, to } = reportPeriod(url.searchParams, days);
  const now = Date.now();
  const expiringLimit = new Date(now + 5 * 86400000);

  const dcs = await prisma.outlet.findMany({
    where: {
      active: true,
      type: "DISTRIBUTION_CENTER",
      id: user.scopeOutlets ? { in: user.scopeOutlets } : undefined,
    },
    select: { id: true, name: true, code: true, province: true },
    orderBy: { code: "asc" },
  });

  if (dcIdParam && !dcs.some((d) => d.id === dcIdParam)) {
    throw new ApiError("INVALID_DC", "ไม่พบศูนย์กระจายสินค้าที่เลือก", 400);
  }

  const dcIds = dcIdParam ? [dcIdParam] : dcs.map((d) => d.id);
  const dcNameMap = new Map(dcs.map((d) => [d.id, d.name]));

  if (dcIds.length === 0) {
    return ok({
      period: { from: from.toISOString(), to: to.toISOString(), days },
      dcs: [],
      selectedDcId: null,
      kpis: {
        stockValue: 0,
        skuCount: 0,
        totalUnits: 0,
        expiringCount: 0,
        expiringValue: 0,
        expiredCount: 0,
        expiredValue: 0,
        lowStockCount: 0,
        pendingPO: 0,
        pendingDO: 0,
        pendingRequests: 0,
        wasteValue: 0,
        receivedPoCount: 0,
        receivedPoValue: 0,
      },
      expiringLots: [],
      lowStockItems: [],
      recentPos: [],
      recentDos: [],
      trips: [],
      wasteReasons: [],
    });
  }

  const [
    lots,
    rules,
    openPos,
    receivedPos,
    openDos,
    pendingRequests,
    trips,
    wastes,
  ] = await Promise.all([
    prisma.stockLot.findMany({
      where: { outletId: { in: dcIds }, qty: { gt: 0 } },
      include: { product: { select: { name: true, sku: true } } },
      orderBy: { expiryDate: "asc" },
    }),
    prisma.replenishmentRule.findMany({
      where: { active: true, outletId: { in: dcIds } },
      include: { product: { select: { name: true, sku: true } } },
    }),
    prisma.purchaseOrder.findMany({
      where: { outletId: { in: dcIds }, status: { in: ["DRAFT", "APPROVED"] } },
      include: { supplier: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
    }),
    prisma.purchaseOrder.findMany({
      where: {
        outletId: { in: dcIds },
        status: "RECEIVED",
        receivedAt: { gte: from, lte: to },
      },
      select: { totalCost: true },
    }),
    prisma.dispatchOrder.findMany({
      where: {
        fromHubId: { in: dcIds },
        status: { in: ["DRAFT", "DISPATCHED"] },
      },
      include: {
        toOutlet: { select: { name: true } },
        items: { select: { qty: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.stockRequest.count({
      where: { hubId: { in: dcIds }, status: "PENDING" },
    }),
    prisma.deliveryTrip.findMany({
      where: {
        dcId: { in: dcIds },
        status: { in: ["PLANNED", "DEPARTED"] },
      },
      include: { _count: { select: { dispatches: true } } },
      orderBy: { scheduledDate: "asc" },
      take: 10,
    }),
    prisma.wasteLog.findMany({
      where: { outletId: { in: dcIds }, createdAt: { gte: from, lte: to } },
      select: { cost: true, reason: true },
    }),
  ]);

  let stockValue = 0;
  let totalUnits = 0;
  const skuSet = new Set<string>();
  let expiringValue = 0;
  let expiredCount = 0;
  let expiredValue = 0;
  const expiringLots: {
    id: string;
    dcName: string;
    productName: string;
    sku: string;
    lotCode: string;
    expiryDate: string;
    daysLeft: number;
    qty: number;
    unitCost: number;
    value: number;
  }[] = [];

  for (const l of lots) {
    const qty = num(l.qty);
    const unitCost = num(l.unitCost);
    const value = qty * unitCost;
    const expTime = l.expiryDate.getTime();
    if (expTime <= now) {
      expiredCount += 1;
      expiredValue += value;
      continue;
    }
    stockValue += value;
    totalUnits += qty;
    skuSet.add(l.productId);
    if (expTime <= expiringLimit.getTime()) {
      expiringValue += value;
      expiringLots.push({
        id: l.id,
        dcName: dcNameMap.get(l.outletId) ?? "-",
        productName: l.product.name,
        sku: l.product.sku,
        lotCode: l.lotCode,
        expiryDate: l.expiryDate.toISOString().slice(0, 10),
        daysLeft: Math.ceil((expTime - now) / 86400000),
        qty,
        unitCost,
        value: +value.toFixed(2),
      });
    }
  }

  const stockMap = new Map(
    Array.from(lotBalances(lots), ([key, value]) => [key, value.available]),
  );
  const lowStockItems = rules
    .map((r) => {
      const available = stockMap.get(`${r.outletId}:${r.productId}`) ?? 0;
      const minQty = num(r.minQty);
      const maxQty = num(r.maxQty);
      return {
        id: r.id,
        dcName: dcNameMap.get(r.outletId) ?? "-",
        productName: r.product.name,
        sku: r.product.sku,
        available,
        minQty,
        maxQty,
        deficit: Math.max(0, maxQty - available),
      };
    })
    .filter((item) => item.available <= item.minQty)
    .sort((a, b) => a.available - a.minQty - (b.available - b.minQty));

  const wasteValue = wastes.reduce((s, w) => s + num(w.cost), 0);
  const byReason = new Map<string, number>();
  for (const w of wastes) {
    const reason = w.reason || "ไม่ระบุ";
    byReason.set(reason, (byReason.get(reason) ?? 0) + num(w.cost));
  }

  const receivedPoValue = receivedPos.reduce((s, p) => s + num(p.totalCost), 0);

  return ok({
    period: { from: from.toISOString(), to: to.toISOString(), days },
    dcs,
    selectedDcId: dcIdParam,
    kpis: {
      stockValue: +stockValue.toFixed(2),
      skuCount: skuSet.size,
      totalUnits: +totalUnits.toFixed(2),
      expiringCount: expiringLots.length,
      expiringValue: +expiringValue.toFixed(2),
      expiredCount,
      expiredValue: +expiredValue.toFixed(2),
      lowStockCount: lowStockItems.length,
      pendingPO: openPos.length,
      pendingDO: openDos.length,
      pendingRequests,
      wasteValue: +wasteValue.toFixed(2),
      receivedPoCount: receivedPos.length,
      receivedPoValue: +receivedPoValue.toFixed(2),
    },
    expiringLots: expiringLots.slice(0, 20),
    lowStockItems: lowStockItems.slice(0, 20),
    recentPos: openPos.slice(0, 10).map((p) => ({
      id: p.id,
      code: p.code,
      supplierName: p.supplier.name,
      status: p.status,
      totalCost: +num(p.totalCost).toFixed(2),
      createdAt: p.createdAt.toISOString(),
    })),
    recentDos: openDos.slice(0, 10).map((d) => ({
      id: d.id,
      code: d.code,
      toOutletName: d.toOutlet.name,
      status: d.status,
      itemCount: d.items.length,
      totalQty: d.items.reduce((s, it) => s + num(it.qty), 0),
      dispatchedAt: d.dispatchedAt?.toISOString() ?? null,
      createdAt: d.createdAt.toISOString(),
    })),
    trips: trips.map((t) => ({
      id: t.id,
      code: t.code,
      routeName: t.routeName,
      driverName: t.driverName ?? "ยังไม่ระบุ",
      scheduledDate: t.scheduledDate.toISOString(),
      status: t.status,
      dispatchCount: t._count.dispatches,
    })),
    wasteReasons: Array.from(byReason, ([reason, cost]) => ({
      reason,
      cost: +cost.toFixed(2),
    })).sort((a, b) => b.cost - a.cost),
  });
});

export const maxDuration = 60;
