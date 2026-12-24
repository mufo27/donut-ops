import { outletFilter } from "@/lib/scope";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("cost.read");
  const pos = await prisma.purchaseOrder.findMany({
    where: {
      status: "RECEIVED",
      ...outletFilter(
        user,
        new URL(req.url).searchParams.get("outletId") || undefined,
      ),
    },
    include: { supplier: true },
  });
  const map: Record<
    string,
    { supplier: string; orders: number; amount: number }
  > = {};
  for (const p of pos) {
    const n = p.supplierId;
    map[n] = map[n] || { supplier: p.supplier.name, orders: 0, amount: 0 };
    map[n].orders += 1;
    map[n].amount += num(p.totalCost);
  }
  return ok(Object.values(map).sort((a, b) => b.amount - a.amount));
});

// Vercel: route นี้ aggregate ข้อมูลหลายพันแถว ให้มีเวลาสูงสุด 60 วินาที
export const maxDuration = 60;
