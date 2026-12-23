import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

const ACTIVE_WHERE = { deletedAt: null, status: "ACTIVE" as const };

function fullName(first?: string, last?: string, fallback?: string) {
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
  if (!v) return null;
  const s = String(v).replace(/[^\d+-]/g, "");
  if (s.length < 8 || s.length > 15)
    throw new ApiError("VALIDATION", "เบอร์โทรต้องยาว 8-15 ตัวเลข");
  return s;
}

export const GET = handler(async (req: Request) => {
  await requirePerm("user.read");
  const view = new URL(req.url).searchParams.get("view") || "active";
  const where: any =
    view === "archived"
      ? { deletedAt: { not: null } }
      : view === "all"
        ? {}
        : { deletedAt: null };
  const rows = await prisma.user.findMany({
    where,
    include: { role: true, outlet: true },
    orderBy: [{ role: { name: "asc" } }, { name: "asc" }],
  });
  return ok(
    rows.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      firstName: u.firstName,
      lastName: u.lastName,
      phone: u.phone,
      education: u.education,
      startDate: u.startDate,
      endDate: u.endDate,
      status: u.status,
      deletedAt: u.deletedAt,
      role: u.role.name,
      roleId: u.roleId,
      outlet: u.outlet?.name ?? null,
      outletId: u.outletId,
      outletCode: u.outlet?.code ?? null,
      outletType: u.outlet?.type ?? null,
      province: u.outlet?.province ?? u.region ?? null,
      region: u.region ?? null,
      createdAt: u.createdAt,
    })),
  );
});

export const POST = handler(async (req: Request) => {
  const actor = await requirePerm("user.write");
  const b = await req.json();
  if (!b.email || !b.roleId)
    throw new ApiError("VALIDATION", "ต้องมีอีเมลและบทบาท");
  const role = await prisma.role.findUnique({ where: { id: b.roleId } });
  if (!role) throw new ApiError("VALIDATION", "ไม่พบบทบาท");

  // rule: HQ_ADMIN must be unique (นับเฉพาะบัญชีที่ยังใช้งานอยู่)
  if (role.name === "HQ_ADMIN") {
    const existing = await prisma.user.findFirst({
      where: { roleId: role.id, ...ACTIVE_WHERE },
    });
    if (existing)
      throw new ApiError(
        "VALIDATION",
        "มีผู้ดูแลระบบ (HQ_ADMIN) อยู่แล้ว — ระบบอนุญาตเพียงคนเดียว",
        409,
      );
  }
  // rule: each branch has only one STORE_MANAGER (ข้ามคนที่พัก/ลาออก)
  if (role.name === "STORE_MANAGER") {
    if (!b.outletId)
      throw new ApiError("VALIDATION", "ผู้จัดการร้านต้องระบุสาขาที่ประจำ");
    const existing = await prisma.user.findFirst({
      where: { roleId: role.id, outletId: b.outletId, ...ACTIVE_WHERE },
    });
    if (existing)
      throw new ApiError(
        "VALIDATION",
        "สาขานี้มีผู้จัดการร้านอยู่แล้ว (อนุญาต 1 คน/ร้าน)",
        409,
      );
  }

  const email = String(b.email).toLowerCase();
  const dup = await prisma.user.findUnique({ where: { email } });
  if (dup)
    throw new ApiError(
      "DUPLICATE",
      dup.deletedAt
        ? "อีเมลนี้เคยใช้แล้ว (บัญชีถูกพักใช้งาน — กู้คืนก่อนถ้าจะใช้ซ้ำ)"
        : "อีเมลนี้ถูกใช้แล้ว",
      409,
    );

  const startDate = parseDate(b.startDate, "วันที่เริ่มงาน");
  const endDate = parseDate(b.endDate, "วันที่สิ้นสุดการทำงาน");
  if (startDate && endDate && endDate < startDate)
    throw new ApiError("VALIDATION", "วันที่สิ้นสุดต้องไม่ก่อนวันเริ่มงาน");
  const status = b.status || "ACTIVE";
  if (!["ACTIVE", "RESIGNED", "TERMINATED"].includes(status))
    throw new ApiError("VALIDATION", "สถานะการทำงานไม่ถูกต้อง");

  if (
    typeof b.password !== "string" ||
    !b.password.trim() ||
    b.password === "123456"
  )
    throw new ApiError("VALIDATION", "กรุณาระบุรหัสผ่านที่ต่างจากรหัสทดลอง");
  const created = await prisma.user.create({
    data: {
      email,
      firstName: b.firstName || null,
      lastName: b.lastName || null,
      name: fullName(b.firstName, b.lastName, b.name),
      phone: cleanPhone(b.phone),
      education: b.education || null,
      startDate,
      endDate,
      status,
      roleId: b.roleId,
      outletId: b.outletId || null,
      region: b.region || null,
      passwordHash: bcrypt.hashSync(b.password, 8),
    },
  });
  await audit({
    userId: actor.id,
    action: "CREATE",
    entity: "user",
    entityId: created.id,
  });
  return ok({ id: created.id, email: created.email, name: created.name }, 201);
});

export const maxDuration = 30;
