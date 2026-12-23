import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { applyPromotions } from "@/lib/promo";

const schema = z.object({
  items: z.array(
    z.object({ productId: z.string(), qty: z.coerce.number().positive() }),
  ),
});

export const POST = handler(async (req: Request) => {
  await requirePerm("sales.read");
  const { items } = schema.parse(await req.json());
  const products = await prisma.product.findMany({
    where: { id: { in: items.map((i) => i.productId) } },
  });
  const pmap: Record<string, any> = {};
  for (const p of products) pmap[p.id] = p;
  const promos = await prisma.promotion.findMany({ where: { active: true } });
  const lines = items.map((i) => ({
    productId: i.productId,
    categoryId: pmap[i.productId]?.categoryId ?? "",
    qty: i.qty,
    unitPrice: num(pmap[i.productId]?.retailPrice),
  }));
  const subtotal = lines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
  const { discount: rawDiscount, applied } = applyPromotions(
    lines,
    promos as any,
  );
  const discount = Math.min(rawDiscount, subtotal);
  return ok({
    subtotal,
    discount,
    total: subtotal - discount,
    promoApplied: applied,
  });
});
