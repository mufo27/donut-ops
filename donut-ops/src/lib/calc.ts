import { prisma } from "@/lib/prisma";
import { num } from "@/lib/api";

// v3: ไม่มีสูตร BOM — ต้นทุนอ้างอิงต่อชิ้นใช้ product.costPrice
// (COGS จริงรายบิลคิดจาก unitCost ของ lot ที่จ่ายออก ซึ่งบันทึกใน lotAllocations ของรายการขาย)
export async function cogsPerUnit(productId: string): Promise<number> {
  const p = await prisma.product.findUnique({ where: { id: productId } });
  return num(p?.costPrice);
}

export async function cogsMap(): Promise<Record<string, number>> {
  const products = await prisma.product.findMany({
    select: { id: true, costPrice: true },
  });
  const map: Record<string, number> = {};
  for (const p of products) map[p.id] = num(p.costPrice);
  return map;
}
// Legacy receipts may have no allocation snapshot.
export function soldCost(
  item: { qty: unknown; productId: string; lotAllocations: unknown },
  prices: Record<string, number>,
) {
  const entries = item.lotAllocations;
  if (
    Array.isArray(entries) &&
    entries.length &&
    entries.every(
      (a) => a && typeof a.qty === "number" && typeof a.unitCost === "number",
    ) &&
    Math.abs(entries.reduce((sum, a) => sum + a.qty, 0) - Number(item.qty)) <
      0.0001
  ) {
    return entries.reduce((sum, a) => sum + a.qty * a.unitCost, 0);
  }
  return Number(item.qty) * (prices[item.productId] ?? 0);
}
