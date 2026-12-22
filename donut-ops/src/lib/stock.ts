import { Prisma, PrismaClient } from "@prisma/client";
import { num, ApiError } from "@/lib/api";

type Tx = Prisma.TransactionClient;
type Client = PrismaClient | Tx;

export type StockKey = {
  outletId: string;
  itemType: "INGREDIENT" | "PRODUCT";
  ingredientId?: string | null;
  productId?: string | null;
};

async function findStock(c: Client, k: StockKey) {
  return c.stock.findFirst({
    where: {
      outletId: k.outletId,
      itemType: k.itemType,
      ...(k.itemType === "INGREDIENT"
        ? { ingredientId: k.ingredientId ?? undefined }
        : { productId: k.productId ?? undefined }),
    },
  });
}

export async function changeStock(
  c: Client,
  k: StockKey,
  delta: number,
  mv: {
    type: any;
    refType?: string;
    refId?: string;
    userId: string;
    note?: string;
    expiryDate?: Date | null;
  },
) {
  const existing = await findStock(c, k);
  const cur = num(existing?.qty);
  const next = cur + delta;
  if (next < -0.0001)
    throw new ApiError(
      "INSUFFICIENT_STOCK",
      `สต๊อกไม่พอ (คงเหลือ ${cur} ต้องการตัด ${Math.abs(delta)})`,
      400,
    );
  let stock;
  if (existing) {
    stock = await c.stock.update({
      where: { id: existing.id },
      data: {
        qty: next,
        expiryDate:
          mv.expiryDate !== undefined ? mv.expiryDate : existing.expiryDate,
      },
    });
  } else {
    stock = await c.stock.create({
      data: {
        outletId: k.outletId,
        itemType: k.itemType,
        ingredientId:
          k.itemType === "INGREDIENT" ? (k.ingredientId ?? null) : null,
        productId: k.itemType === "PRODUCT" ? (k.productId ?? null) : null,
        qty: next,
        expiryDate: mv.expiryDate ?? null,
      },
    });
  }
  await c.stockMovement.create({
    data: {
      outletId: k.outletId,
      itemType: k.itemType,
      ingredientId:
        k.itemType === "INGREDIENT" ? (k.ingredientId ?? null) : null,
      productId: k.itemType === "PRODUCT" ? (k.productId ?? null) : null,
      qty: Math.abs(delta),
      type: mv.type,
      refType: mv.refType,
      refId: mv.refId,
      userId: mv.userId,
      note: mv.note,
      expiryDate: mv.expiryDate ?? null,
    },
  });
  return stock;
}

export async function getStock(c: Client, k: StockKey) {
  return findStock(c, k);
}
