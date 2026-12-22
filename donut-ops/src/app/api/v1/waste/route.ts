import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { changeStock } from "@/lib/stock";
import { outletFilter, assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("waste.read");
  const url = new URL(req.url);
  const filter = outletFilter(
    user,
    url.searchParams.get("outletId") || undefined,
  );
  const rows = await prisma.wasteLog.findMany({
    where: filter,
    include: {
      ingredient: true,
      product: true,
      outlet: { select: { name: true } },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      outletId: r.outletId,
      outlet: r.outlet?.name,
      name: r.product?.name ?? r.ingredient?.name,
      itemType: r.itemType,
      qty: num(r.qty),
      cost: num(r.cost),
      reason: r.reason,
      recordedBy: r.user?.name ?? null,
    })),
  );
});

const schema = z.object({
  outletId: z.string(),
  itemType: z.enum(["INGREDIENT", "PRODUCT"]),
  ingredientId: z.string().optional(),
  productId: z.string().optional(),
  qty: z.coerce.number().positive(),
  reason: z.string().optional(),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("waste.write");
  const body = schema.parse(await req.json());
  assertScope(user, body.outletId);
  let cost = 0;
  await prisma.$transaction(async (tx) => {
    if (body.itemType === "INGREDIENT" && body.ingredientId) {
      const ing = await tx.ingredient.findUnique({
        where: { id: body.ingredientId },
      });
      cost = num(ing?.costPerUnit) * body.qty;
      await changeStock(
        tx,
        {
          outletId: body.outletId,
          itemType: "INGREDIENT",
          ingredientId: body.ingredientId,
        },
        -body.qty,
        { type: "WASTE", refType: "WASTE", userId: user.id, note: body.reason },
      );
    } else if (body.itemType === "PRODUCT" && body.productId) {
      const p = await tx.product.findUnique({ where: { id: body.productId } });
      cost = num(p?.retailPrice) * 0.4 * body.qty;
      await changeStock(
        tx,
        {
          outletId: body.outletId,
          itemType: "PRODUCT",
          productId: body.productId,
        },
        -body.qty,
        { type: "WASTE", refType: "WASTE", userId: user.id, note: body.reason },
      );
    }
    await tx.wasteLog.create({
      data: {
        outletId: body.outletId,
        itemType: body.itemType,
        ingredientId: body.ingredientId,
        productId: body.productId,
        qty: body.qty,
        cost,
        reason: body.reason,
        userId: user.id,
      },
    });
  });
  await audit({
    userId: user.id,
    action: "WASTE",
    entity: "wasteLog",
    meta: body,
  });
  return ok({ cost: +cost.toFixed(2) }, 201);
});
