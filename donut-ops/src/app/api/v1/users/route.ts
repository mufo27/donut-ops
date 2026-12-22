import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

export const GET = handler(async () => {
  await requirePerm("user.read");
  const rows = await prisma.user.findMany({
    include: { role: true, outlet: true },
    orderBy: { createdAt: "asc" },
  });
  return ok(
    rows.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role.name,
      outlet: u.outlet?.name ?? null,
      region: u.region ?? null,
      active: u.active,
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
  // rule: HQ_ADMIN must be unique (only one)
  if (role.name === "HQ_ADMIN") {
    const existing = await prisma.user.findFirst({
      where: { roleId: role.id, active: true },
    });
    if (existing)
      throw new ApiError(
        "VALIDATION",
        "มีผู้ดูแลระบบ (HQ_ADMIN) อยู่แล้ว — ระบบอนุญาตเพียงคนเดียว",
        409,
      );
  }
  // rule: each branch has only one STORE_MANAGER
  if (role.name === "STORE_MANAGER") {
    if (!b.outletId)
      throw new ApiError("VALIDATION", "ผู้จัดการร้านต้องระบุสาขาที่ประจำ");
    const existing = await prisma.user.findFirst({
      where: { roleId: role.id, outletId: b.outletId, active: true },
    });
    if (existing)
      throw new ApiError(
        "VALIDATION",
        "สาขานี้มีผู้จัดการร้านอยู่แล้ว (อนุญาต 1 คน/ร้าน)",
        409,
      );
  }
  const dup = await prisma.user.findUnique({
    where: { email: String(b.email).toLowerCase() },
  });
  if (dup) throw new ApiError("DUPLICATE", "อีเมลนี้ถูกใช้แล้ว", 409);
  const created = await prisma.user.create({
    data: {
      email: String(b.email).toLowerCase(),
      name: b.name,
      roleId: b.roleId,
      outletId: b.outletId || null,
      region: b.region || null,
      passwordHash: bcrypt.hashSync(b.password || "123456", 8),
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
