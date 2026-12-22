import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { changeStock } from "@/lib/stock";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { scanStockAlerts } from "@/lib/notify";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("production.read");
  const url = new URL(req.url);
  const outletId = url.searchParams.get("outletId") || undefined;
  if (outletId) assertScope(user, outletId);
  const rows = await prisma.productionBatch.findMany({
    where: outletId ? { outletId } : {},
    include: {
      product: true,
      outlet: { select: { name: true } },
      producer: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      code: r.code,
      outlet: r.outlet?.name,
      product: r.product?.name,
      qty: num(r.qtyProduced),
      cost: num(r.costTotal),
      producedBy: r.producer?.name ?? null,
      createdAt: r.createdAt.toISOString(),
    })),
  );
});

const schema = z.object({
  outletId: z.string(),
  productId: z.string(),
  qtyProduced: z.coerce.number().positive(),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("production.write");
  const body = schema.parse(await req.json());
  assertScope(user, body.outletId);
  const product = await prisma.product.findUnique({
    where: { id: body.productId },
  });
  if (!product) throw new ApiError("NOT_FOUND", "ไม่พบสินค้า", 404);
  const recipe = await prisma.recipeItem.findMany({
    where: { productId: body.productId },
    include: { ingredient: true },
  });
  if (!recipe.length) throw new ApiError("VALIDATION", "สินค้านี้ยังไม่มีสูตร (BOM)");
  const seq = (await prisma.productionBatch.count()) + 1;
  const code = `BATCH-${String(seq).padStart(6, "0")}`;
  let costTotal = 0;
  await prisma.$transaction(async (tx) => {
    const materials: any[] = [];
    for (const r of recipe) {
      const need = num(r.quantity) * body.qtyProduced;
      costTotal += need * num(r.ingredient.costPerUnit);
      await changeStock(
        tx,
        {
          outletId: body.outletId,
          itemType: "INGREDIENT",
          ingredientId: r.ingredientId,
        },
        -need,
        {
          type: "OUT",
          refType: "BATCH",
          refId: code,
          userId: user.id,
          note: `ผลิต ${product.name} x${body.qtyProduced}`,
        },
      );
      materials.push({ ingredientId: r.ingredientId, qtyUsed: need });
    }
    await changeStock(
      tx,
      { outletId: body.outletId, itemType: "PRODUCT", productId: product.id },
      body.qtyProduced,
      {
        type: "PRODUCE_IN",
        refType: "BATCH",
        refId: code,
        userId: user.id,
        note: `ผลิต ${product.name}`,
      },
    );
    await tx.productionBatch.create({
      data: {
        code,
        outletId: body.outletId,
        productId: product.id,
        qtyProduced: body.qtyProduced,
        costTotal,
        producedBy: user.id,
        materials: { create: materials },
      },
    });
  });
  await audit({
    userId: user.id,
    action: "PRODUCE",
    entity: "productionBatch",
    entityId: code,
  });
  await scanStockAlerts();
  return ok({ code, costTotal: +costTotal.toFixed(2) }, 201);
});
