import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

const ACTIVE_WHERE = { deletedAt: null, status: "ACTIVE" as const };
const STATUSES = ["ACTIVE", "RESIGNED", "TERMINATED"];

function fullName(
  first?: string | null,
  last?: string | null,
  fallback?: string,
) {
  const n = [first, last].filter(Boolean).join(" ").trim();
  return n || fallback || "";
}

function parseDate(v: any, label: string) {
  if (!v) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime()))
    throw new ApiError("VALIDATION", `${label} ไม่ถูกต้อง`);
  return d;
}

function cleanPhone(v: any) {
  if (v === undefined) return undefined;
  if (!v) return null;
  const s = String(v).replace(/[^\d+-]/g, "");
  if (s.length < 8 || s.length > 15)
    throw new ApiError("VALIDATION", "เบอร์โทรต้องยาว 8-15 ตัวเลข");
  return s;
}

export const PATCH = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const actor = await requirePerm("user.write");
    const target = await prisma.user.findUnique({ where: { id: params.id } });
    if (!target) throw new ApiError("NOT_FOUND", "ไม่พบผู้ใช้", 404);
    if (target.deletedAt)
      throw new ApiError(
        "VALIDATION",
        "บัญชีนี้ถูกพักใช้งานแล้ว — กู้คืนก่อนจึงแก้ไขได้",
        409,
      );

    const b = await req.json();
    const data: any = {};

    if (b.firstName !== undefined || b.lastName !== undefined) {
      const first = b.firstName !== undefined ? b.firstName : target.firstName;
      const last = b.lastName !== undefined ? b.lastName : target.lastName;
      const name = fullName(first, last, target.name);
      if (!name) throw new ApiError("VALIDATION", "ต้องระบุชื่อหรือสกุล");
      data.firstName = first || null;
      data.lastName = last || null;
      data.name = name;
    }
    if (b.phone !== undefined) data.phone = cleanPhone(b.phone);
    if (b.education !== undefined) data.education = b.education || null;
    if (b.region !== undefined) data.region = b.region || null;
    if (b.startDate !== undefined)
      data.startDate = parseDate(b.startDate, "วันที่เริ่มงาน");
    if (b.endDate !== undefined)
      data.endDate = parseDate(b.endDate, "วันที่สิ้นสุดการทำงาน");
    if (b.outletId !== undefined) data.outletId = b.outletId || null;

    if (b.status !== undefined) {
      if (!STATUSES.includes(b.status))
        throw new ApiError("VALIDATION", "สถานะการทำงานไม่ถูกต้อง");
      data.status = b.status;
    }
    const nextStatus = data.status ?? target.status;
    const nextEnd = data.endDate !== undefined ? data.endDate : target.endDate;
    if (nextStatus !== "ACTIVE" && !nextEnd) data.endDate = new Date();
    const start = data.startDate ?? target.startDate;
    const end = data.endDate ?? nextEnd;
    if (start && end && new Date(end) < new Date(start))
      throw new ApiError("VALIDATION", "วันที่สิ้นสุดต้องไม่ก่อนวันเริ่มงาน");

    if (b.roleId && b.roleId !== target.roleId) {
      const role = await prisma.role.findUnique({ where: { id: b.roleId } });
      if (!role) throw new ApiError("VALIDATION", "ไม่พบบทบาท");
      data.roleId = b.roleId;
    }
    // ตรวจกฎบทบาทด้วยค่าที่จะใช้จริง (กรณีเปลี่ยนเฉพาะสาขา ก็ต้องเช็ก 1 ผู้จัดการ/ร้าน)
    const effRoleId = data.roleId ?? target.roleId;
    const effRole = await prisma.role.findUnique({ where: { id: effRoleId } });
    if (effRole) {
      const outletId =
        data.outletId === undefined ? target.outletId : data.outletId;
      if (effRole.name === "HQ_ADMIN") {
        const other = await prisma.user.findFirst({
          where: {
            roleId: effRole.id,
            ...ACTIVE_WHERE,
            id: { not: target.id },
          },
        });
        if (other)
          throw new ApiError(
            "VALIDATION",
            "มีผู้ดูแลระบบอยู่แล้ว — ระบบอนุญาตเพียงคนเดียว",
            409,
          );
      }
      if (effRole.name === "STORE_MANAGER") {
        if (!outletId)
          throw new ApiError("VALIDATION", "ผู้จัดการร้านต้องระบุสาขาที่ประจำ");
        const other = await prisma.user.findFirst({
          where: {
            roleId: effRole.id,
            outletId,
            ...ACTIVE_WHERE,
            id: { not: target.id },
          },
        });
        if (other)
          throw new ApiError(
            "VALIDATION",
            "สาขานี้มีผู้จัดการร้านอยู่แล้ว (อนุญาต 1 คน/ร้าน)",
            409,
          );
      }
    }
    if (
      b.password &&
      (typeof b.password !== "string" ||
        !b.password.trim() ||
        b.password === "123456")
    )
      throw new ApiError("VALIDATION", "กรุณาระบุรหัสผ่านที่ต่างจากรหัสทดลอง");
    if (b.password) data.passwordHash = bcrypt.hashSync(String(b.password), 8);

    const saved = await prisma.user.update({ where: { id: target.id }, data });
    await audit({
      userId: actor.id,
      action: "UPDATE",
      entity: "user",
      entityId: target.id,
    });
    return ok({ id: saved.id, name: saved.name, status: saved.status });
  },
);

// soft delete — ซ่อนจากรายการ ไม่กระทบข้อมูลอ้างอิง (ยอดขาย/สต๊อก/audit)
export const DELETE = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const actor = await requirePerm("user.delete");
    const target = await prisma.user.findUnique({
      where: { id: params.id },
      include: { role: true },
    });
    if (!target) throw new ApiError("NOT_FOUND", "ไม่พบผู้ใช้", 404);
    if (target.id === actor.id)
      throw new ApiError(
        "VALIDATION",
        "ไม่สามารถพักใช้งานบัญชีที่ตัวเองล็อกอินอยู่ได้",
        409,
      );
    if (target.role?.name === "HQ_ADMIN") {
      const others = await prisma.user.count({
        where: {
          roleId: target.roleId,
          ...ACTIVE_WHERE,
          id: { not: target.id },
        },
      });
      if (others === 0)
        throw new ApiError(
          "VALIDATION",
          "พักใช้งานผู้ดูแลระบบไม่ได้ — ต้องตั้งผู้ดูแลระบบคนใหม่ก่อน",
          409,
        );
    }

    const saved = await prisma.user.update({
      where: { id: target.id },
      data: {
        deletedAt: new Date(),
        status: target.status === "ACTIVE" ? "RESIGNED" : target.status,
        endDate: target.endDate ?? new Date(),
      },
    });
    await audit({
      userId: actor.id,
      action: "DELETE",
      entity: "user",
      entityId: target.id,
    });
    return ok({ id: saved.id, deleted: true, status: saved.status });
  },
);
