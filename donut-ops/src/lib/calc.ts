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