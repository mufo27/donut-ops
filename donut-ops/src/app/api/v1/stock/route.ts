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
  const rows = await prisma.stock.findMany({
    where: { ...filter, ...(itemType ? { itemType } : {}) },
    include: {
      ingredient: { include: { unit: true } },
      product: true,
      outlet: { select: { name: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
  const data = rows.map((r) => ({
    id: r.id,
    outletId: r.outletId,
    outlet: r.outlet?.name,
    itemType: r.itemType,
    ingredientId: r.ingredientId,
    productId: r.productId,
    name: r.ingredient?.name ?? r.product?.name,
    unit: r.ingredient?.unit?.name ?? "ชิ้น",
    qty: num(r.qty),
    reorder: r.ingredient ? num(r.ingredient.reorderQty) : null,
    cost: r.ingredient ? num(r.ingredient.costPerUnit) : null,
    expiryDate: r.expiryDate ? r.expiryDate.toISOString().slice(0, 10) : null,
    low: r.ingredient ? num(r.qty) <= num(r.ingredient.reorderQty) : false,
  }));
  return ok(data);
});
