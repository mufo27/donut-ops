import { prisma } from "@/lib/prisma";
import { num } from "@/lib/api";
import { NotifType, Severity, OutletType, Prisma } from "@prisma/client";

export type NotifUser = {
  id: string;
  roleName: string;
  scopeOutlets: string[] | null; // null = global
};

// เงื่อนไขมองเห็นแจ้งเตือนตามบทบาท + ขอบเขตสาขา
export function notifWhere(user: NotifUser): Prisma.NotificationWhereInput {
  const and: Prisma.NotificationWhereInput[] = [
    { OR: [{ userId: user.id }, { userId: null }] },
    { OR: [{ roles: { isEmpty: true } }, { roles: { has: user.roleName } }] },
  ];
  if (user.scopeOutlets !== null) {
    and.push({
      OR: [{ outletId: null }, { outletId: { in: user.scopeOutlets } }],
    });
  }
  return { AND: and };
}

export async function notify(opts: {
  userId?: string | null;
  outletId?: string | null;
  roles?: string[];
  type: NotifType;
  severity?: Severity;
  title: string;
  body?: string;
  refType?: string;
  refId?: string;
}) {
  const roles = opts.roles ?? [];
  const existing = await prisma.notification.findFirst({
    where: {
      type: opts.type,
      refId: opts.refId ?? null,
      createdAt: { gte: new Date(Date.now() - 86400000) },
    },
  });
  if (existing) return existing;
  const created = await prisma.notification.create({
    data: {
      userId: opts.userId ?? null,
      outletId: opts.outletId ?? null,
      roles,
      type: opts.type,
      severity: opts.severity ?? Severity.INFO,
      title: opts.title,
      body: opts.body,
      refType: opts.refType,
      refId: opts.refId,
    },
  });
  if (process.env.NODE_ENV === "development")
    console.log("[LINE-mock]", created.severity);
  return created;
}

// บทบาทที่ควรเห็นแจ้งเตือนสต๊อกของ DC vs สาขา
function stockAlertRoles(outletType?: OutletType) {
  return outletType === "DISTRIBUTION_CENTER"
    ? ["DC_STAFF", "HQ_ADMIN"]
    : ["STORE_MANAGER", "NETWORK_MANAGER", "HQ_ADMIN"];
}

export async function scanStockAlerts(withinDays = 5) {
  // ใกล้หมดอายุ: สแกนราย lot
  const lim = Date.now() + withinDays * 86400000;
  const lots = await prisma.stockLot.findMany({
    where: { qty: { gt: 0 }, expiryDate: { lte: new Date(lim) } },
    include: {
      product: { select: { name: true } },
      outlet: { select: { name: true, type: true } },
    },
  });
  let exp = 0;
  for (const l of lots) {
    await notify({
      outletId: l.outletId,
      roles: stockAlertRoles(l.outlet?.type),
      type: NotifType.EXPIRING,
      severity: Severity.CRITICAL,
      title: `สินค้าใกล้หมดอายุ: ${l.product.name}`,
      body: `${l.outlet?.name ?? ""} ล็อต ${l.lotCode} หมดอายุ ${l.expiryDate.toISOString().slice(0, 10)} คงเหลือ ${num(l.qty)}`,
      refType: "LOT",
      refId: "exp:" + l.id,
    });
    exp++;
  }
  // ต่ำกว่า min: เทียบกฎเติมสต๊อกต่อสาขา×สินค้า
  const rules = await prisma.replenishmentRule.findMany({
    where: { active: true },
    include: {
      product: { select: { name: true } },
      outlet: { select: { name: true, type: true } },
    },
  });
  const usable = await prisma.stockLot.groupBy({
    by: ["outletId", "productId"],
    where: { qty: { gt: 0 }, expiryDate: { gt: new Date() } },
    _sum: { qty: true },
  });
  const totals = new Map(
    usable.map((row) => [
      row.outletId + ":" + row.productId,
      num(row._sum.qty),
    ]),
  );
  let low = 0;
  for (const r of rules) {
    const qty = totals.get(r.outletId + ":" + r.productId) ?? 0;
    if (qty <= num(r.minQty)) {
      await notify({
        outletId: r.outletId,
        roles: stockAlertRoles(r.outlet?.type),
        type: NotifType.LOW_STOCK,
        severity: Severity.WARN,
        title: `สินค้าต่ำกว่าจุดเติม: ${r.product.name}`,
        body: `${r.outlet?.name ?? ""} เหลือ ${qty} (min ${num(r.minQty)})`,
        refType: "PRODUCT",
        refId: r.productId + ":" + r.outletId,
      });
      low++;
    }
  }
  return { low, expiring: exp };
}

// ร้านสร้างใบขอสินค้า (หรือระบบร่าง AUTO) → DC ต้องอนุมัติ
export async function notifyStockRequestCreated(
  srNo: string,
  outletName: string,
  hubId: string,
  totalQty: number,
) {
  await notify({
    outletId: hubId,
    roles: ["DC_STAFF", "HQ_ADMIN"],
    type: NotifType.PO_PENDING,
    severity: Severity.WARN,
    title: `ใบขอสินค้ารออนุมัติ: ${srNo}`,
    body: `${outletName} ขอ ${totalQty} ชิ้น`,
    refType: "STOCK_REQUEST",
    refId: srNo,
  });
}

// DC ส่งสินค้าแล้ว → ร้านต้องตรวจรับ
export async function notifyDispatched(
  doNo: string,
  toOutletId: string,
  itemQty: number,
) {
  await notify({
    outletId: toOutletId,
    roles: ["STORE_MANAGER", "CASHIER", "HQ_ADMIN"],
    type: NotifType.DO_PENDING,
    severity: Severity.INFO,
    title: `รอตรวจรับ: ${doNo}`,
    body: `ศูนย์กระจายสินค้าส่งมา ${itemQty} ชิ้น กรุณาตรวจรับ`,
    refType: "DO",
    refId: doNo,
  });
}
