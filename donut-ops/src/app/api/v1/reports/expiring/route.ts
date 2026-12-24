import { reportDays } from "@/lib/reportPeriod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { resolveScopeFilter } from "@/lib/scope";

// เฉพาะล็อตที่ยังขายได้ภายในช่วงวันที่เลือก
export const GET = handler(async (req: Request) => {
  const user = await requirePerm("cost.read");
  const url = new URL(req.url);
  const days = reportDays(url.searchParams, 5);
  const filter = await resolveScopeFilter(
    user,
    url.searchParams.get("outletId") || undefined,
    url.searchParams.get("region") || undefined,
  );
  const lots = await prisma.stockLot.findMany({
    where: {
      qty: { gt: 0 },
      expiryDate: {
        gt: new Date(),
        lte: new Date(Date.now() + days * 86400000),
      },
      ...filter,
    },
    include: {
      product: { select: { name: true, sku: true } },
      outlet: { select: { name: true, type: true } },
    },
    orderBy: { expiryDate: "asc" },
  });
  const now = Date.now();
  let totalValue = 0;
  let expiredValue = 0;
  const byOutlet: Record<
    string,
    { name: string; type: string; lots: number; value: number }
  > = {};
  const rows = lots.map((l) => {
    const value = num(l.qty) * num(l.unitCost);
    const expired = l.expiryDate.getTime() <= now;
    totalValue += value;
    if (expired) expiredValue += value;
    const b = (byOutlet[l.outletId] = byOutlet[l.outletId] || {
      name: l.outlet.name,
      type: l.outlet.type,
      lots: 0,
      value: 0,
    });
    b.lots += 1;
    b.value += value;
    return {
      lotId: l.id,
      outletId: l.outletId,
      outlet: l.outlet.name,
      productId: l.productId,
      name: l.product.name,
      sku: l.product.sku,
      lotCode: l.lotCode,
      expiryDate: l.expiryDate.toISOString().slice(0, 10),
      daysLeft: Math.ceil((l.expiryDate.getTime() - now) / 86400000),
      expired,
      qty: num(l.qty),
      unitCost: num(l.unitCost),
      value: +value.toFixed(2),
    };
  });
  return ok({
    days,
    totalValue: +totalValue.toFixed(2),
    expiredValue: +expiredValue.toFixed(2),
    lotCount: rows.length,
    byOutlet: Object.values(byOutlet).map((b) => ({
      ...b,
      value: +b.value.toFixed(2),
    })),
    lots: rows,
  });
});

export const maxDuration = 60;
