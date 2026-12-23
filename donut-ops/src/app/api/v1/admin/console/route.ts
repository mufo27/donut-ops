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
    products,
    suppliers,
    categories,
    units,
    productsNoCost,
    spokesNoHub,
    negativeStock,
    negativeLots,
    expiredLots,
    poDraft,
    poApproved,
    doDispatched,
    doDraft,
    srPending,
    tripsPlanned,
    tripsDeparted,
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
    prisma.stock.count({ where: { qty: { lt: 0 } } }),
    prisma.stockLot.count({ where: { qty: { lt: 0 } } }),
    prisma.stockLot.count({
      where: { qty: { gt: 0 }, expiryDate: { lte: new Date() } },
    }),
    prisma.purchaseOrder.count({ where: { status: "DRAFT" } }),
    prisma.purchaseOrder.count({ where: { status: "APPROVED" } }),
    prisma.dispatchOrder.count({ where: { status: "DISPATCHED" } }),
    prisma.dispatchOrder.count({ where: { status: "DRAFT" } }),
    prisma.stockRequest.count({ where: { status: "PENDING" } }),
    prisma.deliveryTrip.count({ where: { status: "PLANNED" } }),
    prisma.deliveryTrip.count({ where: { status: "DEPARTED" } }),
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

  // invariant: Stock.qty ต้องเท่ากับผลรวม lot ต่อ outlet×สินค้า
  const [stocks, lotSums] = await Promise.all([
    prisma.stock.findMany({
      select: { outletId: true, productId: true, qty: true },
    }),
    prisma.stockLot.groupBy({
      by: ["outletId", "productId"],
      _sum: { qty: true },
    }),
  ]);
  const sumMap = new Map(
    lotSums.map((s) => [`${s.outletId}:${s.productId}`, num(s._sum.qty)]),
  );
  const mismatch = stocks.filter(
    (s) =>
      Math.abs(num(s.qty) - (sumMap.get(`${s.outletId}:${s.productId}`) ?? 0)) >
      0.001,
  );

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
      key: "lot_mismatch",
      label: "ยอดรวมสต๊อกไม่ตรงผลรวมล็อต (Stock ≠ Σ lot)",
      count: mismatch.length,
      level: mismatch.length ? "bad" : "ok",
    },
    {
      key: "neg_stock",
      label: "สต๊อก/ล็อตติดลบ (ข้อมูลผิดปกติ)",
      count: negativeStock + negativeLots,
      level: negativeStock + negativeLots ? "bad" : "ok",
    },
    {
      key: "expired_lots",
      label: "ล็อตหมดอายุที่ยังมีของค้าง (ควรถูกตัดเป็น waste)",
      count: expiredLots,
      level: expiredLots ? "warn" : "ok",
    },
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
      key: "user_no_outlet",
      label: "ผู้ใช้ที่ต้องมีสาขาแต่ยังไม่กำหนด",
      count: usersNoOutlet,
      level: usersNoOutlet ? "warn" : "ok",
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
    workflow: {
      poDraft,
      poApproved,
      doDispatched,
      doDraft,
      srPending,
      tripsPlanned,
      tripsDeparted,
      pendingTotal: poDraft + poApproved + doDispatched + srPending,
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
