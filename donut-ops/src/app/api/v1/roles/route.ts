import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { PERMISSIONS, ROLE_NAMES, ROLE_PERMISSIONS } from "@/lib/rbac";
import { audit } from "@/lib/audit";

const VALID_PERMS = new Set<string>(PERMISSIONS);

const createRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "ชื่อบทบาทต้องมีอย่างน้อย 2 ตัวอักษร")
    .max(40, "ชื่อบทบาทต้องไม่เกิน 40 ตัวอักษร")
    .regex(
      /^[A-Z0-9_]+$/,
      "รหัสบทบาทใช้ได้เฉพาะตัวพิมพ์ใหญ่ A-Z, ตัวเลข 0-9 และ _",
    ),
  description: z.string().trim().max(200).optional().nullable(),
  permissions: z.array(z.string()).default([]),
});

export const GET = handler(async () => {
  await requirePerm("user.read");
  const roles = await prisma.role.findMany({
    include: {
      permissions: { include: { permission: true } },
      _count: { select: { users: { where: { deletedAt: null } } } },
    },
    orderBy: { name: "asc" },
  });
  return ok(
    roles.map((r) => {
      const dbPerms = r.permissions.map((p) => p.permission.key);
      return {
        id: r.id,
        name: r.name,
        description: r.description,
        isSystem: ROLE_NAMES.includes(r.name),
        userCount: r._count.users,
        permissions:
          dbPerms.length > 0 ? dbPerms : (ROLE_PERMISSIONS[r.name] ?? []),
      };
    }),
  );
});

export const POST = handler(async (req: Request) => {
  const actor = await requirePerm("user.write");
  const body = createRoleSchema.parse(await req.json());
  const invalid = body.permissions.filter((k) => !VALID_PERMS.has(k));
  if (invalid.length > 0) {
    throw new ApiError(
      "VALIDATION",
      `ไม่พบสิทธิ์ในระบบ: ${invalid.join(", ")}`,
      400,
    );
  }
  const uniquePerms = [...new Set(body.permissions)];

  const created = await prisma.$transaction(async (tx) => {
    const role = await tx.role.create({
      data: {
        name: body.name,
        description: body.description || null,
      },
    });
    if (uniquePerms.length > 0) {
      await Promise.all(
        uniquePerms.map((key) =>
          tx.permission.upsert({
            where: { key },
            update: {},
            create: { key },
          }),
        ),
      );
      const perms = await tx.permission.findMany({
        where: { key: { in: uniquePerms } },
        select: { id: true },
      });
      await tx.rolePermission.createMany({
        data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
      });
    }
    return role;
  });

  await audit({
    userId: actor.id,
    action: "CREATE",
    entity: "role",
    entityId: created.id,
    meta: { name: created.name, permissionCount: uniquePerms.length },
  });

  return ok(
    {
      id: created.id,
      name: created.name,
      description: created.description,
      isSystem: false,
      userCount: 0,
      permissions: uniquePerms,
    },
    201,
  );
});
