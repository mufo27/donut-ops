import { prisma } from "@/lib/prisma";
import { num } from "@/lib/api";

export async function cogsPerUnit(productId: string): Promise<number> {
  const recipe = await prisma.recipeItem.findMany({
    where: { productId },
    include: { ingredient: true },
  });
  return recipe.reduce(
    (s, r) => s + num(r.quantity) * num(r.ingredient.costPerUnit),
    0,
  );
}

export async function cogsMap(): Promise<Record<string, number>> {
  const items = await prisma.recipeItem.findMany({
    include: { ingredient: true },
  });
  const map: Record<string, number> = {};
  for (const r of items)
    map[r.productId] =
      (map[r.productId] || 0) + num(r.quantity) * num(r.ingredient.costPerUnit);
  return map;
}
