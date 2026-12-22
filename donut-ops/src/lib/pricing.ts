import { num } from "@/lib/api";

// เลือกหน่วยราคาตามช่องทาง (RETAIL ใช้ retailPrice, WHOLESALE ใช้ wholesalePrice)
export function unitPrice(
  product: { retailPrice: any; wholesalePrice: any },
  orderType: "RETAIL" | "WHOLESALE",
): number {
  if (orderType === "WHOLESALE") {
    const w = num(product.wholesalePrice);
    return w > 0 ? w : num(product.retailPrice) * 0.8;
  }
  return num(product.retailPrice);
}
