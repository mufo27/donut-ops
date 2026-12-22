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
    and.push({ OR: [{ outletId: null }, { outletId: { in: user.scopeOutlets } }] });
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
  console.log(`[LINE-mock] ${created.severity}: ${created.title}`);
  return created;
}

// บทบาทที่ควรเห็นแจ้งเตือนระดับ "วัตถุดิบคงคลัง" ของแต่ละประเภทสาขา
function stockAlertRoles(outletType?: OutletType) {
  return outletType === "PRODUCTION_HUB"
    ? ["HUB_PRODUCTION", "HQ_ADMIN"]
    : ["STORE_MANAGER", "NETWORK_MANAGER", "HQ_ADMIN"];
}

export async function scanStockAlerts(withinDays = 3) {
  const stocks = await prisma.stock.findMany({
    where: { itemType: "INGREDIENT" },
    include: {
      ingredient: { include: { unit: true } },
      outlet: { select: { name: true, type: true } },
    },
  });
  const lim = Date.now() + withinDays * 86400000;
  let low = 0,
    exp = 0;
  for (const s of stocks) {
    if (!s.ingredient) continue;
    const roles = stockAlertRoles(s.outlet?.type);
    if (num(s.qty) > 0 && num(s.qty) <= num(s.ingredient.reorderQty)) {
      await notify({
        outletId: s.outletId,
        roles,
        type: NotifType.LOW_STOCK,
        severity: Severity.WARN,
        title: `วัตถุดิบใกล้หมด: ${s.ingredient.name}`,
        body: `${s.outlet?.name ?? ""} เหลือ ${num(s.qty)} ${s.ingredient.unit?.name} (จุดสั่งซื้อ ${num(s.ingredient.reorderQty)})`,
        refType: "INGREDIENT",
        refId: s.ingredientId + ":" + s.outletId,
      });
      low++;
    }
    if (s.expiryDate && s.expiryDate.getTime() <= lim && num(s.qty) > 0) {
      await notify({
        outletId: s.outletId,
        roles,
        type: NotifType.EXPIRING,
        severity: Severity.CRITICAL,
        title: `วัตถุดิบใกล้หมดอายุ: ${s.ingredient.name}`,
        body: `หมดอายุ ${s.expiryDate.toISOString().slice(0, 10)} คงเหลือ ${num(s.qty)}`,
        refType: "INGREDIENT",
        refId: "exp:" + s.ingredientId + ":" + s.outletId,
      });
      exp++;
    }
  }
  return { low, expiring: exp };
}

// ร้านสร้างใบสั่งสินค้า → ศูนย์ผลิตต้องอนุมัติ
export async function notifyStockRequestCreated(srNo: string, outletName: string, hubId: string, totalQty: number) {
  await notify({
    outletId: hubId,
    roles: ["HUB_PRODUCTION", "HQ_ADMIN"],
    type: NotifType.PO_PENDING,
    severity: Severity.WARN,
    title: `ใบสั่งสินค้ารออนุมัติ: ${srNo}`,
    body: `${outletName} สั่ง ${totalQty} ชิ้น`,
    refType: "STOCK_REQUEST",
    refId: srNo,
  });
}

// ศูนย์ผลิตส่งสินค้าแล้ว → ร้านต้องตรวจรับ
export async function notifyDispatched(doNo: string, toOutletId: string, itemQty: number) {
  await notify({
    outletId: toOutletId,
    roles: ["STORE_MANAGER", "CASHIER", "HQ_ADMIN"],
    type: NotifType.DO_PENDING,
    severity: Severity.INFO,
    title: `รอตรวจรับ: ${doNo}`,
    body: `ศูนย์ผลิตส่งสินค้ามา ${itemQty} ชิ้น กรุณาตรวจรับ`,
    refType: "DO",
    refId: doNo,
  });
}
