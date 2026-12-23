import {
  buildCacheKey,
  getOrSetCache,
  okCached,
  timeBucket,
} from "@/lib/cache";
import { lotBalances } from "@/lib/inventory";
import { prisma } from "@/lib/prisma";
import { handler, requirePerm, num } from "@/lib/api";
import { cogsMap, soldCost } from "@/lib/calc";
import { outletFilter } from "@/lib/scope";

type Agg = {
  revenue: number;
  cogs: number;
  orders: number;
  retail: number;
  wholesale: number;
};
const newAgg = (): Agg => ({
  revenue: 0,
  cogs: 0,
  orders: 0,
  retail: 0,
  wholesale: 0,
});

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("executive.read");
  const url = new URL(req.url);
  const days = Math.max(1, Number(url.searchParams.get("days") || 30));
  const to = url.searchParams.get("to")
    ? new Date(url.searchParams.get("to")!)
    : new Date();
  const from = new Date(to.getTime() - days * 86400000);
  const prevTo = from;
  const prevFrom = new Date(from.getTime() - (to.getTime() - from.getTime()));

  const f = outletFilter(user, url.searchParams.get("outletId") || undefined);
  let ids: string[] | null;
  if (typeof f.outletId === "string") ids = [f.outletId];
  else if (f.outletId && (f.outletId as any).in) ids = (f.outletId as any).in;
  else ids = user.scopeOutlets;

  const franchiseeParam = url.searchParams.get("franchiseeId") || "";
  const regionParam = url.searchParams.get("region") || "";
  const orderTypeParam = url.searchParams.get("orderType") || "";
  const orderTypeFilter: { orderType?: "RETAIL" | "WHOLESALE" } =
    orderTypeParam === "RETAIL" || orderTypeParam === "WHOLESALE"
      ? { orderType: orderTypeParam }
      : {};

  const cacheKey = buildCacheKey({
    resource: "reports:executive",
    scope: user.scopeOutlets,
    params: {
      days,
      to: timeBucket(url.searchParams.get("to"), 60),
      outletId: url.searchParams.get("outletId") || "",
      franchiseeId: franchiseeParam,
      region: regionParam,
      orderType: orderTypeParam,
    },
  });

  const { data, status } = await getOrSetCache(cacheKey, 60, async () => {
    // รายการตัวเลือกตัวกรองทั้งหมดตามขอบเขตสิทธิ์ผู้ใช้
    const allAccessibleOutlets = await prisma.outlet.findMany({
      where: {
        active: true,
        ...(user.scopeOutlets ? { id: { in: user.scopeOutlets } } : {}),
      },
      include: { franchisee: true },
      orderBy: { code: "asc" },
    });
    const franchiseeMap = new Map<string, string>();
    const regionSet = new Set<string>();
    const storesList: {
      id: string;
      name: string;
      type: string;
      region: string | null;
      franchiseeId: string | null;
      franchiseeName: string;
    }[] = [];
    for (const o of allAccessibleOutlets) {
      if (o.type === "DISTRIBUTION_CENTER") continue;
      if (o.franchiseeId && o.franchisee) {
        franchiseeMap.set(o.franchiseeId, o.franchisee.name);
      }
      if (o.region) regionSet.add(o.region);
      storesList.push({
        id: o.id,
        name: o.name,
        type: o.type,
        region: o.region,
        franchiseeId: o.franchiseeId,
        franchiseeName: o.franchisee?.name ?? "บริษัท",
      });
    }
    const franchiseesList = Array.from(franchiseeMap, ([id, name]) => ({
      id,
      name,
    }));
    const regionsList = Array.from(regionSet).sort();

    const outletWhere: any = {
      active: true,
      ...(ids ? { id: { in: ids } } : {}),
    };
    if (franchiseeParam === "COMPANY") outletWhere.franchiseeId = null;
    else if (franchiseeParam) outletWhere.franchiseeId = franchiseeParam;
    if (regionParam) outletWhere.region = regionParam;

    const outlets = await prisma.outlet.findMany({
      where: outletWhere,
      include: { franchisee: true },
      orderBy: { code: "asc" },
    });
    const filteredIds =
      franchiseeParam || regionParam ? outlets.map((o) => o.id) : ids;
    const ofilter = filteredIds ? { outletId: { in: filteredIds } } : {};

    const [orders, prevOrders, wastes, expenses, cogs] = await Promise.all([
      prisma.saleOrder.findMany({
        where: {
          status: "PAID",
          createdAt: { gte: from, lte: to },
          ...orderTypeFilter,
          ...ofilter,
        },
        include: {
          items: { include: { product: { include: { category: true } } } },
        },
      }),
      prisma.saleOrder.findMany({
        where: {
          status: "PAID",
          createdAt: { gte: prevFrom, lt: prevTo },
          ...orderTypeFilter,
          ...ofilter,
        },
        include: { items: true },
      }),
      prisma.wasteLog.findMany({
        where: { createdAt: { gte: from, lte: to }, ...ofilter },
      }),
      prisma.expense.findMany({
        where: { date: { gte: from, lte: to }, ...ofilter },
      }),
      cogsMap(),
    ]);

    const byOutlet: Record<string, Agg> = {};
    const byOutletPrev: Record<string, number> = {};
    const byProduct: Record<
      string,
      {
        name: string;
        category: string;
        qty: number;
        revenue: number;
        cogs: number;
      }
    > = {};
    const byCat: Record<string, number> = {};
    let revenue = 0,
      cogsTotal = 0,
      retail = 0,
      wholesale = 0,
      prevRevenue = 0;

    for (const o of orders) {
      revenue += num(o.total);
      const a = (byOutlet[o.outletId] = byOutlet[o.outletId] || newAgg());
      a.revenue += num(o.total);
      a.orders += 1;
      if (o.orderType === "RETAIL") {
        retail += num(o.total);
        a.retail += num(o.total);
      } else {
        wholesale += num(o.total);
        a.wholesale += num(o.total);
      }
      const ratio = num(o.subtotal) > 0 ? num(o.total) / num(o.subtotal) : 0;
      for (const it of o.items) {
        const c = soldCost(it, cogs);
        cogsTotal += c;
        a.cogs += c;
        const p = (byProduct[it.productId] = byProduct[it.productId] || {
          name: it.product.name,
          category: it.product.category.name,
          qty: 0,
          revenue: 0,
          cogs: 0,
        });
        p.qty += num(it.qty);
        p.revenue += num(it.lineTotal) * ratio;
        p.cogs += c;
        byCat[it.product.category.name] =
          (byCat[it.product.category.name] || 0) + num(it.lineTotal) * ratio;
      }
    }
    for (const o of prevOrders) {
      prevRevenue += num(o.total);
      byOutletPrev[o.outletId] = (byOutletPrev[o.outletId] || 0) + num(o.total);
    }

    const wasteValue = wastes.reduce((s, w) => s + num(w.cost), 0);
    const wasteByOutlet: Record<string, number> = {};
    for (const w of wastes)
      wasteByOutlet[w.outletId] =
        (wasteByOutlet[w.outletId] || 0) + num(w.cost);
    const byReason = new Map<string, number>();
    for (const w of wastes) {
      const reason = w.reason || "ไม่ระบุ";
      byReason.set(reason, (byReason.get(reason) ?? 0) + num(w.cost));
    }
    const branchExpense = new Map<string, number>();
    for (const e of expenses)
      branchExpense.set(
        e.outletId,
        (branchExpense.get(e.outletId) ?? 0) + num(e.amount),
      );
    const expenseTotal = expenses.reduce((s, e) => s + num(e.amount), 0);

    const grossProfit = revenue - cogsTotal;
    const operatingProfit = grossProfit - wasteValue - expenseTotal;
    const growthPct = prevRevenue
      ? +(((revenue - prevRevenue) / prevRevenue) * 100).toFixed(1)
      : null;

    // branch ranking
    const branches = outlets
      .map((o) => {
        const a = byOutlet[o.id] || newAgg();
        const gp = a.revenue - a.cogs;
        const wv = wasteByOutlet[o.id] || 0;
        const prev = byOutletPrev[o.id] || 0;
        const g = prev ? +(((a.revenue - prev) / prev) * 100).toFixed(1) : null;
        const wastePct = a.revenue ? +((wv / a.revenue) * 100).toFixed(1) : 0;
        const marginPct = a.revenue ? +((gp / a.revenue) * 100).toFixed(1) : 0;
        const flag =
          wastePct > 7
            ? "waste_high"
            : g !== null && g < -15
              ? "declining"
              : g !== null && g > 15
                ? "growing"
                : "ok";
        return {
          id: o.id,
          name: o.name,
          type: o.type,
          region: o.region,
          franchisee: o.franchisee?.name ?? "บริษัท",
          revenue: +a.revenue.toFixed(2),
          operatingProfit: +(gp - wv - (branchExpense.get(o.id) ?? 0)).toFixed(
            2,
          ),
          royaltyEstimate: +(
            (a.revenue * num(o.franchisee?.royaltyPct)) /
            100
          ).toFixed(2),
          grossProfit: +gp.toFixed(2),
          marginPct,
          wastePct,
          growthPct: g,
          flag,
        };
      })
      .sort((a, b) => b.revenue - a.revenue);

    // product margin
    const products = Object.values(byProduct)
      .map((p) => ({
        name: p.name,
        category: p.category,
        qty: +p.qty.toFixed(0),
        revenue: +p.revenue.toFixed(2),
        margin: +(p.revenue - p.cogs).toFixed(2),
        marginPct: p.revenue
          ? +(((p.revenue - p.cogs) / p.revenue) * 100).toFixed(1)
          : 0,
      }))
      .sort((a, b) => b.margin - a.margin);

    // alerts (lot-level)
    const lotRows = await prisma.stockLot.findMany({
      where: { qty: { gt: 0 }, ...ofilter },
      include: { product: { select: { name: true } } },
    });
    const lim = Date.now() + 5 * 86400000;
    const expiring = lotRows
      .filter(
        (l) =>
          l.expiryDate.getTime() > lim - 5 * 86400000 &&
          l.expiryDate.getTime() <= lim,
      )
      .map((l) => ({
        name: l.product.name,
        lotCode: l.lotCode,
        qty: num(l.qty),
        daysLeft: Math.ceil((l.expiryDate.getTime() - Date.now()) / 86400000),
      }))
      .sort((a, b) => a.daysLeft - b.daysLeft);
    const ruleRows = await prisma.replenishmentRule.findMany({
      where: { active: true, ...ofilter },
      include: { product: { select: { name: true } } },
    });
    const stockMap = new Map(
      Array.from(lotBalances(lotRows), ([key, value]) => [
        key,
        value.available,
      ]),
    );
    const lowStock = ruleRows
      .filter(
        (r) =>
          (stockMap.get(`${r.outletId}:${r.productId}`) ?? 0) <= num(r.minQty),
      )
      .map((r) => ({
        name: r.product.name,
        qty: stockMap.get(`${r.outletId}:${r.productId}`) ?? 0,
        reorder: num(r.minQty),
      }));
    const [pendingPO, pendingDO] = await Promise.all([
      prisma.purchaseOrder.count({
        where: {
          status: "DRAFT",
          ...(filteredIds ? { outletId: { in: filteredIds } } : {}),
        },
      }),
      prisma.dispatchOrder.count({
        where: {
          status: "DISPATCHED",
          ...(filteredIds ? { toOutletId: { in: filteredIds } } : {}),
        },
      }),
    ]);

    // insights (rule-based)
    const insights: { level: string; text: string }[] = [];
    const top = branches[0],
      worst = [...branches].sort(
        (a, b) => (a.growthPct ?? 0) - (b.growthPct ?? 0),
      )[0];
    if (top)
      insights.push({
        level: "good",
        text: `สาขาที่ทำยอดสูงสุดคือ “${top.name}” (฿${Math.round(top.revenue).toLocaleString()} · margin ${top.marginPct}%)`,
      });
    if (worst && worst.growthPct !== null && worst.growthPct < 0)
      insights.push({
        level: "bad",
        text: `“${worst.name}” ยอดลดลง ${Math.abs(worst.growthPct)}% เทียบช่วงก่อน — ควรตรวจสอบ`,
      });
    const wasteBranch = [...branches].sort(
      (a, b) => b.wastePct - a.wastePct,
    )[0];
    if (wasteBranch && wasteBranch.wastePct > 6)
      insights.push({
        level: "warn",
        text: `“${wasteBranch.name}” มี waste ${wasteBranch.wastePct}% สูงกว่าเกณฑ์ — เสี่ยงสั่งเกิน/เก็บไม่หมด`,
      });
    const lowMargin = products
      .filter((p) => p.qty >= 20)
      .sort((a, b) => a.marginPct - b.marginPct)[0];
    if (lowMargin && lowMargin.marginPct < 35)
      insights.push({
        level: "warn",
        text: `เมนู “${lowMargin.name}” margin ต่ำ (${lowMargin.marginPct}%) — ทบทวนราคา/ต้นทุน`,
      });
    if (wholesale && revenue && wholesale / revenue > 0.4)
      insights.push({
        level: "info",
        text: `พึ่งพาขายส่ง ${Math.round((wholesale / revenue) * 100)}% — กระจายความเสี่ยงช่องทางปลีก`,
      });
    if (expiring.length)
      insights.push({
        level: "warn",
        text: `สินค้าใกล้หมดอายุ ${expiring.length} รายการ (${expiring[0].name} เหลือ ${expiring[0].daysLeft} วัน) — เร่งใช้/ลดการสั่ง`,
      });
    if (growthPct !== null)
      insights.push({
        level: growthPct >= 0 ? "good" : "bad",
        text: `ยอดขายรวม${growthPct >= 0 ? "เติบโต" : "ลดลง"} ${Math.abs(growthPct)}% เทียบช่วง ${days} วันก่อนหน้า`,
      });

    return {
      period: { from: from.toISOString(), to: to.toISOString(), days },
      filters: {
        franchisees: franchiseesList,
        regions: regionsList,
        stores: storesList,
      },
      wasteReasons: Array.from(byReason, ([reason, cost]) => ({
        reason,
        cost,
      })).sort((a, b) => b.cost - a.cost),
      pnl: {
        revenue: +revenue.toFixed(2),
        cogs: +cogsTotal.toFixed(2),
        grossProfit: +grossProfit.toFixed(2),
        grossMarginPct: revenue
          ? +((grossProfit / revenue) * 100).toFixed(1)
          : 0,
        wasteValue: +wasteValue.toFixed(2),
        expenseTotal: +expenseTotal.toFixed(2),
        operatingProfit: +operatingProfit.toFixed(2),
        operatingMarginPct: revenue
          ? +((operatingProfit / revenue) * 100).toFixed(1)
          : 0,
        orders: orders.length,
      },
      growth: {
        current: +revenue.toFixed(2),
        previous: +prevRevenue.toFixed(2),
        pct: growthPct,
      },
      channels: {
        retail: +retail.toFixed(2),
        wholesale: +wholesale.toFixed(2),
        retailShare: revenue ? +(retail / revenue).toFixed(3) : 0,
        wholesaleShare: revenue ? +(wholesale / revenue).toFixed(3) : 0,
      },
      categories: Object.entries(byCat)
        .map(([name, v]) => ({ name, revenue: +v.toFixed(2) }))
        .sort((a, b) => b.revenue - a.revenue),
      branches,
      topProducts: products.slice(0, 6),
      lowMarginProducts: [...products]
        .filter((p) => p.revenue > 0)
        .sort((a, b) => a.marginPct - b.marginPct)
        .slice(0, 4),
      alerts: {
        expiringCount: expiring.length,
        expiring: expiring.slice(0, 8),
        lowStock,
        pendingPO,
        pendingDO,
      },
      insights,
    };
  });
  return okCached(data, status);
});

// Vercel: route นี้ aggregate ข้อมูลหลายพันแถว ให้มีเวลาสูงสุด 60 วินาที
export const maxDuration = 60;
