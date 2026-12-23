import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { PERMISSIONS, ROLE_NAMES } from "@/lib/rbac";
import { audit } from "@/lib/audit";

const VALID_PERMS = new Set<string>(PERMISSIONS);
const LOCKED_ADMIN_PERMS = ["user.read", "user.write", "admin.view"];

const updateRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "ชื่อบทบาทต้องมีอย่างน้อย 2 ตัวอักษร")
    .max(40, "ชื่อบทบาทต้องไม่เกิน 40 ตัวอักษร")
    .regex(
      /^[A-Z0-9_]+$/,
      "รหัสบทบาทใช้ได้เฉพาะตัวพิมพ์ใหญ่ A-Z, ตัวเลข 0-9 และ _",
    )
    .optional(),
  description: z.string().trim().max(200).optional().nullable(),
  permissions: z.array(z.string()).optional(),
});

export const PATCH = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const actor = await requirePerm("user.write");
    const role = await prisma.role.findUnique({ where: { id: params.id } });
    if (!role) throw new ApiError("NOT_FOUND", "ไม่พบบทบาท", 404);

    const isSystem = ROLE_NAMES.includes(role.name);
    const body = updateRoleSchema.parse(await req.json());

    if (body.name && body.name !== role.name && isSystem) {
      throw new ApiError(
        "FORBIDDEN",
        "ไม่สามารถเปลี่ยนรหัสบทบาทมาตรฐานของระบบได้",
        400,
      );
    }

    let uniquePerms: string[] | undefined;
    if (body.permissions !== undefined) {
      const invalid = body.permissions.filter((k) => !VALID_PERMS.has(k));
      if (invalid.length > 0) {
        throw new ApiError(
          "VALIDATION",
          `ไม่พบสิทธิ์ในระบบ: ${invalid.join(", ")}`,
          400,
        );
      }
      uniquePerms = [...new Set(body.permissions)];
      if (role.name === "HQ_ADMIN") {
        const missing = LOCKED_ADMIN_PERMS.filter(
          (k) => !uniquePerms!.includes(k),
        );
        if (missing.length > 0) {
          throw new ApiError(
            "VALIDATION",
            `บทบาทผู้ดูแลระบบต้องคงสิทธิ์หลักไว้: ${missing.join(", ")}`,
            400,
          );
        }
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const r = await tx.role.update({
        where: { id: role.id },
        data: {
          ...(body.name !== undefined && !isSystem ? { name: body.name } : {}),
          ...(body.description !== undefined
            ? { description: body.description || null }
            : {}),
        },
      });
      if (uniquePerms !== undefined) {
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
        }
        const perms = uniquePerms.length
          ? await tx.permission.findMany({
              where: { key: { in: uniquePerms } },
              select: { id: true },
            })
          : [];
        await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
        if (perms.length > 0) {
          await tx.rolePermission.createMany({
            data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
          });
        }
      }
      return r;
    });

    await audit({
      userId: actor.id,
      action: "UPDATE",
      entity: "role",
      entityId: updated.id,
      meta: {
        name: updated.name,
        ...(uniquePerms !== undefined
          ? { permissionCount: uniquePerms.length }
          : {}),
      },
    });

    return ok({
      id: updated.id,
      name: updated.name,
      description: updated.description,
      isSystem,
      ...(uniquePerms !== undefined ? { permissions: uniquePerms } : {}),
    });
  },
);

export const DELETE = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const actor = await requirePerm("user.write");
    const role = await prisma.role.findUnique({
      where: { id: params.id },
      include: { _count: { select: { users: true } } },
    });
    if (!role) throw new ApiError("NOT_FOUND", "ไม่พบบทบาท", 404);
    if (ROLE_NAMES.includes(role.name)) {
      throw new ApiError(
        "FORBIDDEN",
        "ไม่สามารถลบบทบาทมาตรฐานของระบบได้",
        400,
      );
    }
    if (role._count.users > 0) {
      throw new ApiError(
        "CONFLICT",
        `ไม่สามารถลบบทบาทที่มีผู้ใช้ผูกอยู่ (${role._count.users} บัญชี)`,
        409,
      );
    }
    await prisma.role.delete({ where: { id: role.id } });
    await audit({
      userId: actor.id,
      action: "DELETE",
      entity: "role",
      entityId: role.id,
      meta: { name: role.name },
    });
    return ok({ deleted: true });
  },
);
