import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";

// สาขาที่ user ปัจจุบัน "มีสิทธิ์เห็น" สำหรับตัวสลับสาขา (ต่างจาก /outlets ที่ใช้ CRUD โดย franchise.read)
export const GET = handler(async () => {
  const user = await requireAuth();
  const where: any = { active: true };
  if (user.scopeOutlets !== null) where.id = { in: user.scopeOutlets };
  const rows = await prisma.outlet.findMany({
    where,
    select: { id: true, code: true, name: true, type: true, region: true },
    orderBy: { code: "asc" },
  });
  return ok({ global: user.scopeOutlets === null, outlets: rows });
});
