import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm } from "@/lib/api";
import { priceOrder } from "@/lib/pricing";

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
  const promos = await prisma.promotion.findMany({ where: { active: true } });
  const { subtotal, discount, total, applied } = priceOrder(
    items,
    products,
    "RETAIL",
    promos,
  );
  return ok({ subtotal, discount, total, promoApplied: applied });
});
