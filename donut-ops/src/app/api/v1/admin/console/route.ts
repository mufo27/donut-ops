import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm } from "@/lib/api";
import { notifWhere } from "@/lib/notify";

const startedAt = Date.now();

export const GET = handler(async () => {
  const user = await requirePerm("admin.view");

  let dbOk = true;
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    dbOk = false;
  }

  const [
    users,
    activeUsers,
    archivedUsers,
    roles,
    outlets,
    franchisees,
    products,
    suppliers,
    categories,
    units,
    productsNoCost,
    spokesNoHub,
    dcsNoRegion,
    importTotal,
    importFailed,
    lastImport,
    recentAudit,
    unread,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { deletedAt: null, status: "ACTIVE" } }),
    prisma.user.count({ where: { deletedAt: { not: null } } }),
    prisma.role.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.outlet.count({ where: { active: true } }),
    prisma.franchisee.count(),
    prisma.product.count({ where: { active: true } }),
    prisma.supplier.count(),
    prisma.category.count(),
    prisma.unit.count(),
    prisma.product.findMany({
      where: { active: true, costPrice: 0 },
      select: { name: true, sku: true },
    }),
    prisma.outlet.count({
      where: {
        active: true,
        type: { not: "DISTRIBUTION_CENTER" },
        hubId: null,
      },
    }),
    prisma.outlet.count({
      where: {
        active: true,
        type: "DISTRIBUTION_CENTER",
        OR: [{ region: null }, { region: "" }],
      },
    }),
    prisma.importJob.count(),
    prisma.importJob.count({
      where: { status: { in: ["FAILED", "PARTIAL"] } },
    }),
    prisma.importJob.findFirst({
      orderBy: { createdAt: "desc" },
      select: {
        fileName: true,
        status: true,
        okRows: true,
        errorRows: true,
        createdAt: true,
      },
    }),
    prisma.auditLog.findMany({
      take: 12,
      orderBy: { createdAt: "desc" },
      include: { user: { select: { name: true } } },
    }),
    prisma.notification.count({
      where: { ...notifWhere(user), reads: { none: { userId: user.id } } },
    }),
  ]);

  const activeByRole = await prisma.user.groupBy({
    by: ["roleId"],
    where: { deletedAt: null, status: "ACTIVE" },
    _count: { _all: true },
  });
  const roleUserCount = new Map(
    activeByRole.map((r) => [r.roleId, r._count._all] as const),
  );

  const usersNoOutlet = await prisma.user.count({
    where: {
      deletedAt: null,
      status: "ACTIVE",
      outletId: null,
      role: { name: { in: ["CASHIER", "STORE_MANAGER", "DC_STAFF"] } },
    },
  });

  const issues = [
    {
      key: "no_cost",
      label: "สินค้าที่ยังไม่ตั้งราคาทุน",
      count: productsNoCost.length,
      level: productsNoCost.length ? "warn" : "ok",
      sample: productsNoCost.slice(0, 3).map((p) => p.name),
    },
    {
      key: "no_hub",
      label: "สาขาที่ยังไม่ผูกศูนย์กระจายสินค้า (DC)",
      count: spokesNoHub,
      level: spokesNoHub ? "warn" : "ok",
    },
    {
      key: "dc_no_region",
      label: "ศูนย์กระจายสินค้า (DC) ที่ยังไม่ระบุเขต",
      count: dcsNoRegion,
      level: dcsNoRegion ? "warn" : "ok",
    },
    {
      key: "user_no_outlet",
      label: "ผู้ใช้ที่ต้องมีสาขาแต่ยังไม่กำหนด",
      count: usersNoOutlet,
      level: usersNoOutlet ? "warn" : "ok",
    },
    {
      key: "import_failed",
      label: "งานนำเข้าข้อมูล (Import) ล้มเหลว/บางส่วน",
      count: importFailed,
      level: importFailed ? "bad" : "ok",
    },
  ];

  const totalMaster = products + suppliers + categories + units;

  return ok({
    health: {
      dbOk,
      env: process.env.NODE_ENV || "development",
      version: "BranchFlow v3",
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      user: user.name,
    },
    counts: {
      users,
      activeUsers,
      archivedUsers,
      roles: roles.length,
      permissions: (user.permissions || []).length,
      outlets,
      franchisees,
      suppliers,
      categories,
      units,
      products,
      totalMaster,
    },
    dataQuality: issues,
    imports: {
      total: importTotal,
      failed: importFailed,
      lastImport,
    },
    access: {
      byRole: roles.map((r) => ({
        role: r.name,
        users: roleUserCount.get(r.id) ?? 0,
      })),
      usersNoOutlet,
    },
    audit: recentAudit.map((a) => ({
      id: a.id,
      action: a.action,
      entity: a.entity,
      user: a.user?.name ?? "ระบบ",
      at: a.createdAt.toISOString(),
    })),
    unread,
  });
});

export const maxDuration = 60;
