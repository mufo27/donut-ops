import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { outletFilter } from "@/lib/scope";

// ราย lot ต่อ outlet×สินค้า (FEFO เห็นชัด: เรียงหมดอายุเก่าสุดก่อน)
export const GET = handler(async (req: Request) => {
  const user = await requirePerm("lot.read");
  const url = new URL(req.url);
  const filter = outletFilter(
    user,
    url.searchParams.get("outletId") || undefined,
  );
  const productId = url.searchParams.get("productId") || undefined;
  const includeZero = url.searchParams.get("includeZero") === "1";
  const rows = await prisma.stockLot.findMany({
    where: {
      ...filter,
      ...(productId ? { productId } : {}),
      ...(includeZero ? {} : { qty: { gt: 0 } }),
    },
    include: {
      product: { select: { name: true, sku: true } },
      outlet: { select: { name: true } },
    },
    orderBy: [{ expiryDate: "asc" }, { receivedAt: "asc" }],
  });
  const now = Date.now();
  const first = new Set<string>();
  const data = rows.map((l) => {
    const key = l.outletId + ":" + l.productId;
    const pickFirst =
      l.expiryDate.getTime() > now && num(l.qty) > 0 && !first.has(key);
    if (pickFirst) first.add(key);
    return {
      pickFirst,
      id: l.id,
      outletId: l.outletId,
      outlet: l.outlet?.name,
      productId: l.productId,
      name: l.product?.name,
      sku: l.product?.sku,
      lotCode: l.lotCode,
      expiryDate: l.expiryDate.toISOString().slice(0, 10),
      daysLeft: Math.ceil((l.expiryDate.getTime() - now) / 86400000),
      expired: l.expiryDate.getTime() <= now,
      qty: num(l.qty),
      unitCost: user.permissions.includes("cost.read")
        ? num(l.unitCost)
        : undefined,
      sourceType: l.sourceType,
      receivedAt: l.receivedAt.toISOString(),
    };
  });
  return ok(data);
});
