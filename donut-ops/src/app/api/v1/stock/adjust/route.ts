import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { changeStock } from "@/lib/stock";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { scanStockAlerts } from "@/lib/notify";

const schema = z.object({
  outletId: z.string(),
  itemType: z.enum(["INGREDIENT", "PRODUCT"]),
  ingredientId: z.string().optional(),
  productId: z.string().optional(),
  mode: z.enum(["delta", "set"]),
  value: z.coerce.number(),
  reason: z.string().optional(),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("stock.adjust");
  const body = schema.parse(await req.json());
  assertScope(user, body.outletId);
  const key = {
    outletId: body.outletId,
    itemType: body.itemType,
    ingredientId: body.ingredientId,
    productId: body.productId,
  };
  await prisma.$transaction(async (tx) => {
    const cur = await tx.stock.findFirst({
      where: {
        outletId: body.outletId,
        itemType: body.itemType,
        ...(body.itemType === "INGREDIENT"
          ? { ingredientId: body.ingredientId }
          : { productId: body.productId }),
      },
    });
    const delta = body.mode === "set" ? body.value - num(cur?.qty) : body.value;
    if (delta !== 0)
      await changeStock(tx, key, delta, {
        type: "ADJUST",
        refType: "ADJUST",
        userId: user.id,
        note: body.reason,
      });
  });
  await audit({
    userId: user.id,
    action: "STOCK_ADJUST",
    entity: "stock",
    meta: body,
  });
  await scanStockAlerts();
  return ok({ done: true });
});
