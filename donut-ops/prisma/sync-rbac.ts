/* ซิงก์ตาราง Permission และ RolePermission ให้ตรงกับ src/lib/rbac.ts
   - ปลอดภัย: เพิ่มเฉพาะสิทธิ์/การผูกสิทธิ์ที่ยังขาด ไม่ลบข้อมูลใดๆ
   - ไม่แตะต้อง User, Outlet, Franchisee, Product หรือรายการธุรกรรม
   รัน: npx tsx prisma/sync-rbac.ts */
import { PrismaClient } from "@prisma/client";
import { PERMISSIONS, ROLE_LABELS, ROLE_PERMISSIONS } from "../src/lib/rbac";

const prisma = new PrismaClient();

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error("กรุณาตั้งค่า DATABASE_URL ก่อนรันสคริปต์");
  }

  let addedPerms = 0;
  for (const key of PERMISSIONS) {
    const existing = await prisma.permission.findUnique({ where: { key } });
    if (!existing) {
      await prisma.permission.create({ data: { key } });
      addedPerms++;
    }
  }

  const perms = await prisma.permission.findMany();
  const permId = new Map(perms.map((p) => [p.key, p.id]));

  let addedLinks = 0;
  for (const [roleName, keys] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: {
        name: roleName,
        description: ROLE_LABELS[roleName] ?? roleName,
      },
    });
    for (const key of keys) {
      const permissionId = permId.get(key);
      if (!permissionId) continue;
      const existing = await prisma.rolePermission.findUnique({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
      });
      if (!existing) {
        await prisma.rolePermission.create({
          data: { roleId: role.id, permissionId },
        });
        addedLinks++;
      }
    }
  }

  console.log(
    `sync-rbac: เสร็จสมบูรณ์ (เพิ่ม Permission ${addedPerms} รายการ · เพิ่ม RolePermission ${addedLinks} รายการ)`,
  );
}

main()
  .catch((err) => {
    console.error("sync-rbac failed:", err?.message ?? err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
