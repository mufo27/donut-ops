import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { outletFilter } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("stock.read");
  const url = new URL(req.url);
  const itemType = (url.searchParams.get("itemType") as any) || undefined;
  const filter = outletFilter(
    user,
    url.searchParams.get("outletId") || undefined,
  );
  const rows = await prisma.stockMovement.findMany({
    where: { ...filter, ...(itemType ? { itemType } : {}) },
    include: {
      ingredient: true,
      product: true,
      outlet: { select: { name: true } },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      outlet: r.outlet?.name,
      itemType: r.itemType,
      name: r.ingredient?.name ?? r.product?.name,
      type: r.type,
      qty: num(r.qty),
      refType: r.refType,
      refId: r.refId,
      note: r.note,
      user: r.user?.name,
    })),
  );
});
