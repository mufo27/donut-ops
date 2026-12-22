import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { outletFilter } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("stock.read");
  const url = new URL(req.url);
  const within = Number(url.searchParams.get("withinDays") ?? 5);
  const filter = outletFilter(
    user,
    url.searchParams.get("outletId") || undefined,
  );
  const lim = new Date(Date.now() + within * 86400000);
  const rows = await prisma.stock.findMany({
    where: {
      itemType: "INGREDIENT",
      qty: { gt: 0 },
      expiryDate: { lte: lim },
      ...filter,
    },
    include: {
      ingredient: { include: { unit: true } },
      outlet: { select: { name: true } },
    },
  });
  const data = rows
    .map((r) => ({
      id: r.id,
      name: r.ingredient?.name,
      unit: r.ingredient?.unit?.name,
      qty: num(r.qty),
      outlet: r.outlet?.name,
      expiryDate: r.expiryDate!.toISOString().slice(0, 10),
      daysLeft: Math.ceil((r.expiryDate!.getTime() - Date.now()) / 86400000),
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft);
  return ok(data);
});
