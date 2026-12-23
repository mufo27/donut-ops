import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { adjustLot } from "@/lib/stock";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { scanStockAlerts } from "@/lib/notify";

const schema = z.object({
  outletId: z.string(),
  productId: z.string(),
  lotId: z.string(),
  mode: z.enum(["delta", "set"]),
  value: z.coerce.number(),
  reason: z.string().trim().min(1).max(500),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("stock.adjust");
  const body = schema.parse(await req.json());
  assertScope(user, body.outletId);
  await prisma.$transaction(async (tx) => {
    if (body.mode === "set")
      await tx.$queryRaw`SELECT id FROM "StockLot" WHERE id=${body.lotId} AND "outletId"=${body.outletId} AND "productId"=${body.productId} FOR UPDATE`;
    const lot = await tx.stockLot.findFirst({
      where: {
        id: body.lotId,
        outletId: body.outletId,
        productId: body.productId,
      },
    });
    if (!lot) throw new ApiError("NOT_FOUND", "ไม่พบล็อตสินค้า", 404);
    const delta = body.mode === "set" ? body.value - num(lot.qty) : body.value;
    if (delta !== 0)
      await adjustLot(
        tx,
        {
          outletId: body.outletId,
          productId: body.productId,
          lotId: body.lotId,
        },
        delta,
        {
          type: "ADJUST",
          refType: "ADJUST",
          userId: user.id,
          note: body.reason,
        },
      );
  });
  await audit({
    userId: user.id,
    action: "STOCK_ADJUST",
    entity: "stockLot",
    entityId: body.lotId,
    meta: body,
  });
  await scanStockAlerts();
  return ok({ done: true });
});
