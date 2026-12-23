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
  const productId = url.searchParams.get("productId") || undefined;
  const lotId = url.searchParams.get("lotId") || undefined;
  const rows = await prisma.stockMovement.findMany({
    where: {
      ...filter,
      ...(productId ? { productId } : {}),
      ...(lotId ? { lotId } : {}),
    },
    include: {
      product: true,
      lot: { select: { lotCode: true } },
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
      name: r.product?.name,
      lotCode: r.lot?.lotCode ?? null,
      type: r.type,
      qty: num(r.qty),
      refType: r.refType,
      refId: r.refId,
      note: r.note,
      user: r.user?.name,
    })),
  );
});
