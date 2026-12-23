import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";

// สาขาปลายทางที่ user "เลือกส่งสินค้าไปได้" (ไม่พึ่ง franchise.read)
// - global (HQ_ADMIN/EXEC/ACCOUNT) → ทุกสาขา
// - NETWORK_MANAGER → เฉพาะสาขาในโซน (region) ที่ดูแล
export const GET = handler(async () => {
  const user = await requireAuth();
  const where: any = { active: true, type: { not: "DISTRIBUTION_CENTER" } };
  if (user.roleName === "DC_STAFF")
    where.hubId = { in: user.scopeOutlets ?? [] };
  else if (user.scopeOutlets !== null) {
    where.id = { in: user.scopeOutlets };
  }
  const rows = await prisma.outlet.findMany({
    where,
    select: {
      id: true,
      code: true,
      name: true,
      type: true,
      region: true,
      hubId: true,
    },
    orderBy: { code: "asc" },
  });
  return ok(rows);
});
