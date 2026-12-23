import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const actor = await requirePerm("user.delete");
    const target = await prisma.user.findUnique({
      where: { id: params.id },
      include: { role: true },
    });
    if (!target) throw new ApiError("NOT_FOUND", "ไม่พบผู้ใช้", 404);
    if (!target.deletedAt)
      throw new ApiError("VALIDATION", "บัญชีนี้ไม่ได้ถูกพักใช้งาน", 409);

    // คืนสภาพ: ปล่อยอีเมลให้ว่างไม่ได้ (unique) → ถ้ามีบัญชีอื่นใช้อีเมลเดียวกันอยู่ ห้ามกู้
    const clash = await prisma.user.findFirst({
      where: { email: target.email, id: { not: target.id }, deletedAt: null },
    });
    if (clash) throw new ApiError("DUPLICATE", "มีบัญชีอื่นใช้อีเมลนี้ อยู่แล้ว", 409);

    // กฎ 1 คน/ร้าน ต้องเช็กตอนกู้คืนด้วย
    if (target.role?.name === "STORE_MANAGER" && target.outletId) {
      const other = await prisma.user.findFirst({
        where: {
          roleId: target.roleId,
          outletId: target.outletId,
          deletedAt: null,
          status: "ACTIVE",
          id: { not: target.id },
        },
      });
      if (other)
        throw new ApiError(
          "VALIDATION",
          `สาขานี้มีผู้จัดการร้านอยู่แล้ว (${other.name}) — เปลี่ยนคนเดิมก่อน`,
          409,
        );
    }

    const saved = await prisma.user.update({
      where: { id: target.id },
      data: { deletedAt: null, status: "ACTIVE", endDate: null },
    });
    await audit({
      userId: actor.id,
      action: "UPDATE",
      entity: "user",
      entityId: target.id,
    });
    return ok({
      id: saved.id,
      name: saved.name,
      status: saved.status,
      restored: true,
    });
  },
);
