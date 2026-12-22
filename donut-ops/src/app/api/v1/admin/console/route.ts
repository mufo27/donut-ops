import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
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
    roles,
    outlets,
    franchisees,
    ingredients,
    products,
    suppliers,
    categories,
    units,
    productsNoRecipe,
    ingredientsNoReorder,
    spokesNoHub,
    negativeStock,
    poDraft,
    poApproved,
    doDispatched,
    doDraft,
    importTotal,
    importFailed,
    lastImport,
    recentAudit,
    unread,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { deletedAt: null, status: "ACTIVE" } }),
    prisma.role.findMany({
      include: { _count: { select: { users: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.outlet.count({ where: { active: true } }),
    prisma.franchisee.count(),
    prisma.ingredient.count({ where: { active: true } }),
    prisma.product.count({ where: { active: true } }),
    prisma.supplier.count(),
    prisma.category.count(),
    prisma.unit.count(),
    prisma.product.findMany({
      where: { active: true, recipe: { none: {} } },
      select: { name: true, sku: true },
    }),
    prisma.ingredient.count({ where: { active: true, reorderQty: 0 } }),
    prisma.outlet.count({
      where: { active: true, type: { not: "PRODUCTION_HUB" }, hubId: null },
    }),
    prisma.stock.count({ where: { qty: { lt: 0 } } }),
    prisma.purchaseOrder.count({ where: { status: "DRAFT" } }),
    prisma.purchaseOrder.count({ where: { status: "APPROVED" } }),
    prisma.dispatchOrder.count({ where: { status: "DISPATCHED" } }),
    prisma.dispatchOrder.count({ where: { status: "DRAFT" } }),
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

  // ผู้ใช้ที่บทบาทต้องผูกสาขา แต่ยังไม่มี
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
      role: { name: { in: ["CASHIER", "STORE_MANAGER", "HUB_PRODUCTION"] } },
    },
  });

  const issues = [
    {
      key: "no_recipe",
      label: "สินค้าที่ยังไม่มีสูตร (BOM)",
      count: productsNoRecipe.length,
      level: productsNoRecipe.length ? "warn" : "ok",
      sample: productsNoRecipe.slice(0, 3).map((p) => p.name),
    },
    {
      key: "no_reorder",
      label: "วัตถุดิบที่ไม่ได้ตั้งจุดสั่งซื้อ",
      count: ingredientsNoReorder,
      level: ingredientsNoReorder ? "info" : "ok",
    },
    {
      key: "no_hub",
      label: "สาขาที่ยังไม่ผูกศูนย์ผลิต (hub)",
      count: spokesNoHub,
      level: spokesNoHub ? "warn" : "ok",
    },
    {
      key: "neg_stock",
      label: "สต๊อกติดลบ (ข้อมูลผิดปกติ)",
      count: negativeStock,
      level: negativeStock ? "bad" : "ok",
    },
    {
      key: "user_no_outlet",
      label: "ผู้ใช้ที่ต้องมีสาขาแต่ยังไม่กำหนด",
      count: usersNoOutlet,
      level: usersNoOutlet ? "warn" : "ok",
    },
  ];

  const totalMaster = ingredients + products + suppliers + categories + units;

  return ok({
    health: {
      dbOk,
      env: process.env.NODE_ENV || "development",
      version: "DonutOps v2",
      uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
      user: user.name,
    },
    counts: {
      users,
      activeUsers,
      roles: roles.length,
      permissions: (user.permissions || []).length,
      outlets,
      franchisees,
      suppliers,
      categories,
      units,
      ingredients,
      products,
      totalMaster,
    },
    dataQuality: issues,
    workflow: {
      poDraft,
      poApproved,
      doDispatched,
      doDraft,
      pendingTotal: poDraft + poApproved + doDispatched,
      importTotal,
      importFailed,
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

// Vercel: route นี้ aggregate ข้อมูลหลายพันแถว ให้มีเวลาสูงสุด 60 วินาที
export const maxDuration = 60;

