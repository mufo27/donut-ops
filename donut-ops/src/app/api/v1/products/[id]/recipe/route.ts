import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { audit } from "@/lib/audit";
import { cogsPerUnit } from "@/lib/calc";

export const GET = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    await requirePerm("recipe.read");
    const recipe = await prisma.recipeItem.findMany({
      where: { productId: params.id },
      include: { ingredient: { include: { unit: true } } },
    });
    const cogs = await cogsPerUnit(params.id);
    return ok({
      productId: params.id,
      items: recipe,
      cogsPerUnit: +cogs.toFixed(2),
    });
  },
);

export const PUT = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("recipe.write");
    const product = await prisma.product.findUnique({
      where: { id: params.id },
    });
    if (!product) throw new ApiError("NOT_FOUND", "ไม่พบสินค้า", 404);
    const body = await req.json();
    const items: any[] = Array.isArray(body) ? body : (body.items ?? []);
    await prisma.$transaction(async (tx) => {
      await tx.recipeItem.deleteMany({ where: { productId: params.id } });
      for (const it of items) {
        if (!it.ingredientId || num(it.quantity) <= 0) continue;
        const ing = await tx.ingredient.findUnique({
          where: { id: it.ingredientId },
        });
        if (!ing) continue;
        await tx.recipeItem.create({
          data: {
            productId: params.id,
            ingredientId: it.ingredientId,
            quantity: it.quantity,
            unitId: ing.unitId,
          },
        });
      }
    });
    await audit({
      userId: user.id,
      action: "SET_RECIPE",
      entity: "product",
      entityId: params.id,
    });
    return ok({ saved: true });
  },
);
