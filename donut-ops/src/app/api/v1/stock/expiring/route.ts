import { reportDays } from "@/lib/reportPeriod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { outletFilter } from "@/lib/scope";

// เฉพาะล็อตที่ยังขายได้ภายในช่วงวันที่เลือก
export const GET = handler(async (req: Request) => {
  const user = await requirePerm("stock.read");
  const url = new URL(req.url);
  const within = reportDays(url.searchParams, 5, "withinDays");
  const filter = outletFilter(
    user,
    url.searchParams.get("outletId") || undefined,
  );
  const lim = new Date(Date.now() + within * 86400000);
  const rows = await prisma.stockLot.findMany({
    where: {
      qty: { gt: 0 },
      expiryDate: { gt: new Date(), lte: lim },
      ...filter,
    },
    include: {
      product: { select: { name: true, sku: true } },
      outlet: { select: { name: true } },
    },
  });
  const data = rows
    .map((r) => ({
      id: r.id,
      productId: r.productId,
      name: r.product?.name,
      lotCode: r.lotCode,
      unit: "ชิ้น",
      qty: num(r.qty),
      unitCost: user.permissions.includes("cost.read")
        ? num(r.unitCost)
        : undefined,
      outletId: r.outletId,
      outlet: r.outlet?.name,
      expiryDate: r.expiryDate.toISOString().slice(0, 10),
      daysLeft: Math.ceil((r.expiryDate.getTime() - Date.now()) / 86400000),
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft);
  return ok(data);
});
