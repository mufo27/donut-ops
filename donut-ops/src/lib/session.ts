import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function getCurrentUser() {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;
  // ตรวจสถานะบัญชีสด ๆ — บัญชีที่ถูกพักใช้งาน/ลาออก ต้องใช้สิทธิ์ต่อไม่ได้
  // แม้ JWT เดิมยังไม่หมดอายุ (soft delete ต้องมีผลจริง)
  const live = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { deletedAt: true, status: true },
  });
  if (!live || live.deletedAt || live.status !== "ACTIVE") return null;
  return session.user;
}
