import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm } from "@/lib/api";
import { ROLE_PERMISSIONS } from "@/lib/rbac";

export const GET = handler(async () => {
  await requirePerm("user.read");
  const roles = await prisma.role.findMany({
    include: { permissions: { include: { permission: true } } },
  });
  return ok(
    roles.map((r) => ({
      id: r.id,
      name: r.name,
      description: r.description,
      permissions:
        ROLE_PERMISSIONS[r.name] ?? r.permissions.map((p) => p.permission.key),
    })),
  );
});
