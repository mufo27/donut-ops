import type { Product } from "@prisma/client";
import { applyPromotions, type PromoInput } from "@/lib/promo";
import { ApiError, num } from "@/lib/api";

// เลือกหน่วยราคาตามช่องทาง (RETAIL ใช้ retailPrice, WHOLESALE ใช้ wholesalePrice)
export function unitPrice(
  product: Pick<Product, "retailPrice" | "wholesalePrice">,
  orderType: "RETAIL" | "WHOLESALE",
): number {
  if (orderType === "WHOLESALE") {
    const w = num(product.wholesalePrice);
    return w > 0 ? w : num(product.retailPrice) * 0.8;
  }
  return num(product.retailPrice);
}

type PricedProduct = Pick<
  Product,
  "id" | "active" | "categoryId" | "retailPrice" | "wholesalePrice"
>;

export function priceOrder(
  items: { productId: string; qty: number }[],
  products: PricedProduct[],
  orderType: "RETAIL" | "WHOLESALE",
  promotions: PromoInput[],
  wholesaleDiscount = 0,
) {
  const byId = new Map(products.map((product) => [product.id, product]));
  const lines = items.map(({ productId, qty }) => {
    const product = byId.get(productId);
    if (!product?.active)
      throw new ApiError("NOT_FOUND", "ไม่พบสินค้าที่เปิดขาย", 404);
    return {
      productId,
      qty,
      categoryId: product.categoryId ?? "",
      unitPrice: unitPrice(product, orderType),
    };
  });
  const subtotal = lines.reduce(
    (sum, line) => sum + line.qty * line.unitPrice,
    0,
  );
  const result =
    orderType === "RETAIL"
      ? applyPromotions(lines, promotions)
      : { discount: wholesaleDiscount, applied: [] };
  const discount = Math.min(result.discount, subtotal);
  return {
    lines,
    subtotal,
    discount,
    total: subtotal - discount,
    applied: result.applied,
  };
}
