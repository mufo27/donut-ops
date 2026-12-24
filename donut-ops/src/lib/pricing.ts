// เลือกหน่วยราคาตามช่องทาง (RETAIL ใช้ retailPrice, WHOLESALE ใช้ wholesalePrice)
// ใช้ได้ทั้งฝั่ง server และ client (ไม่นำเข้า module ฝั่ง server)
export function unitPrice(
  product: { retailPrice: unknown; wholesalePrice: unknown },
  orderType: "RETAIL" | "WHOLESALE",
): number {
  const retail = Number(product.retailPrice ?? 0);
  if (orderType === "WHOLESALE") {
    const wholesale = Number(product.wholesalePrice ?? 0);
    return wholesale > 0 ? wholesale : Math.round(retail * 0.8 * 100) / 100;
  }
  return retail;
}
