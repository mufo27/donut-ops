import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";

// สาขาปลายทางที่ user "เลือกส่งสินค้าไปได้" (ไม่พึ่ง franchise.read)
// - global (HQ_ADMIN/EXEC/ACCOUNT) → ทุกสาขา
// - DC_STAFF → ทุกสาขา (ศูนย์กระจายสินค้ากลางส่งทั่วเครือข่าย)
// - NETWORK_MANAGER → เฉพาะสาขาในโซน (region) ที่ดูแล
export const GET = handler(async () => {
  const user = await requireAuth();
  const where: any = { active: true, type: { not: "DISTRIBUTION_CENTER" } };
  if (user.scopeOutlets !== null && user.roleName !== "DC_STAFF") {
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
