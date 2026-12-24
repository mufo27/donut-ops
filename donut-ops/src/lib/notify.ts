import { prisma } from "@/lib/prisma";
import { num } from "@/lib/api";
import { NotifType, Severity, OutletType, Prisma } from "@prisma/client";

export type NotifUser = {
  id: string;
  roleName: string;
  scopeOutlets: string[] | null; // null = global
};

// เงื่อนไขมองเห็นแจ้งเตือนตามบทบาท + ขอบเขตสาขา (ต้องระบุ userId หรือ roles ชัดเจน)
export function notifWhere(user: NotifUser): Prisma.NotificationWhereInput {
  const and: Prisma.NotificationWhereInput[] = [
    {
      OR: [
        { userId: user.id },
        { userId: null, roles: { has: user.roleName } },
      ],
    },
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

// บทบาทที่ควรเห็นแจ้งเตือนสต๊อกของ DC vs สาขา (เฉพาะผู้รับผิดชอบตรง)
function stockAlertRoles(outletType?: OutletType) {
  return outletType === "DISTRIBUTION_CENTER"
    ? ["DC_STAFF"]
    : ["STORE_MANAGER", "NETWORK_MANAGER"];
}

export async function scanStockAlerts(withinDays = 5) {
  // ใกล้หมดอายุ: สแกนราย lot
  const now = new Date();
  const lim = now.getTime() + withinDays * 86400000;
  const lots = await prisma.stockLot.findMany({
    where: { qty: { gt: 0 }, expiryDate: { gt: now, lte: new Date(lim) } },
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
    roles: ["DC_STAFF"],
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
    roles: ["STORE_MANAGER", "CASHIER"],
    type: NotifType.DO_PENDING,
    severity: Severity.INFO,
    title: `รอตรวจรับ: ${doNo}`,
    body: `ศูนย์กระจายสินค้าส่งมา ${itemQty} ชิ้น กรุณาตรวจรับ`,
    refType: "DO",
    refId: doNo,
  });
}

// สร้าง PO ใหม่ → แจ้งผู้อนุมัติตามเขต (DC ไม่มีเขต → ผู้บริหาร)
export async function notifyPoPending(opts: {
  id: string;
  code: string;
  outletId: string;
  dcName?: string | null;
  region?: string | null;
  totalCost: number;
  itemCount: number;
}) {
  const hasRegion = !!opts.region?.trim();
  await notify({
    outletId: opts.outletId,
    roles: [hasRegion ? "NETWORK_MANAGER" : "EXECUTIVE"],
    type: NotifType.PO_PENDING,
    severity: Severity.WARN,
    title: `ใบสั่งซื้อรออนุมัติ: ${opts.code}`,
    body: `${opts.dcName ?? "ศูนย์กระจายสินค้า"} · ${opts.itemCount} รายการ · มูลค่า ${opts.totalCost.toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท`,
    refType: "PO",
    refId: opts.id,
  });
}

// อนุมัติ PO แล้ว → แจ้งเจ้าหน้าที่ DC เพื่อรับเข้าสินค้า
export async function notifyPoApproved(opts: {
  id: string;
  code: string;
  outletId: string;
  totalCost: number;
}) {
  await notify({
    outletId: opts.outletId,
    roles: ["DC_STAFF"],
    type: NotifType.DO_PENDING,
    severity: Severity.INFO,
    title: `ใบสั่งซื้ออนุมัติแล้ว: ${opts.code}`,
    body: `พร้อมรับเข้าสินค้าเป็นล็อต มูลค่า ${opts.totalCost.toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท`,
    refType: "PO_APPROVED",
    refId: "approved:" + opts.id,
  });
}

// ผลการพิจารณา SR → แจ้งผู้จัดการร้านผู้ขอ
export async function notifyStockRequestResult(opts: {
  code: string;
  outletId: string;
  hubName?: string | null;
  status: "CONVERTED" | "REJECTED";
  dispatchCode?: string | null;
}) {
  const converted = opts.status === "CONVERTED";
  await notify({
    outletId: opts.outletId,
    roles: ["STORE_MANAGER"],
    type: NotifType.REPLENISH,
    severity: converted ? Severity.INFO : Severity.WARN,
    title: converted
      ? `ใบขอสินค้าอนุมัติแล้ว: ${opts.code}`
      : `ใบขอสินค้าถูกปฏิเสธ: ${opts.code}`,
    body: converted
      ? `${opts.hubName ?? "ศูนย์กระจายสินค้า"} แปลงเป็นใบส่ง ${opts.dispatchCode ?? ""} แล้ว`
      : `${opts.hubName ?? "ศูนย์กระจายสินค้า"} ปฏิเสธคำขอนี้ กรุณาตรวจสอบ`,
    refType: "SR_RESULT",
    refId: "sr-res:" + opts.code,
  });
}

// ระบบร่าง SR อัตโนมัติ → แจ้งผู้จัดการร้านเจ้าของสาขา
export async function notifyAutoReplenishCreated(
  srNo: string,
  outletId: string,
  totalQty: number,
) {
  await notify({
    outletId,
    roles: ["STORE_MANAGER"],
    type: NotifType.REPLENISH,
    severity: Severity.INFO,
    title: `ระบบร่างใบขอสินค้าให้: ${srNo}`,
    body: `สร้างจากกฎเติมสต๊อก รวม ${totalQty} ชิ้น รอ DC อนุมัติ`,
    refType: "SR_AUTO",
    refId: "sr-auto:" + srNo,
  });
}

// ตรวจรับ DO แล้วมีส่วนต่าง (ขาด) → แจ้ง DC และผู้จัดการเขต
export async function notifyDispatchVariance(opts: {
  code: string;
  fromHubId: string;
  toOutletId: string;
  toOutletName?: string | null;
  itemCount: number;
  totalShort: number;
}) {
  const body = `${opts.toOutletName ?? "สาขา"} รับขาด ${opts.itemCount} รายการ (รวม ${opts.totalShort} ชิ้น) บันทึกเป็นของเสียระหว่างขนส่งแล้ว`;
  await Promise.all([
    notify({
      outletId: opts.fromHubId,
      roles: ["DC_STAFF"],
      type: NotifType.DO_PENDING,
      severity: Severity.WARN,
      title: `ตรวจรับไม่ครบ: ${opts.code}`,
      body,
      refType: "DO_VARIANCE",
      refId: "do-var-dc:" + opts.code,
    }),
    notify({
      outletId: opts.toOutletId,
      roles: ["NETWORK_MANAGER"],
      type: NotifType.DO_PENDING,
      severity: Severity.WARN,
      title: `ตรวจรับไม่ครบ: ${opts.code}`,
      body,
      refType: "DO_VARIANCE",
      refId: "do-var-nm:" + opts.code,
    }),
  ]);
}

// พนักงานปิดกะเงินสด → แจ้งผู้จัดการร้านตรวจสอบ และแจ้งบัญชีเฉพาะกรณีมีผลต่าง
export async function notifyShiftClosed(opts: {
  id: string;
  outletId: string;
  outletName?: string | null;
  cashierName?: string | null;
  expected: number;
  counted: number;
  variance: number;
}) {
  const hasVariance = Math.abs(opts.variance) >= 0.01;
  const code = opts.id.slice(-6);
  const diffText = hasVariance
    ? `ผลต่าง ${opts.variance > 0 ? "+" : ""}${opts.variance.toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท`
    : "ยอดตรง";
  await notify({
    outletId: opts.outletId,
    roles: ["STORE_MANAGER"],
    type: NotifType.PO_PENDING,
    severity: hasVariance ? Severity.WARN : Severity.INFO,
    title: `กะเงินสดปิดแล้วรอตรวจสอบ: กะ ${code}`,
    body: `${opts.cashierName ?? "พนักงาน"} · คาดไว้ ${opts.expected.toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท · นับได้ ${opts.counted.toLocaleString("th-TH", { maximumFractionDigits: 2 })} บาท (${diffText})`,
    refType: "SHIFT_CLOSED",
    refId: "shift:" + opts.id,
  });
  if (hasVariance) {
    await notify({
      outletId: opts.outletId,
      roles: ["ACCOUNTANT"],
      type: NotifType.PO_PENDING,
      severity: Severity.WARN,
      title: `กะเงินสดมีผลต่าง: กะ ${code}`,
      body: `${opts.outletName ?? "สาขา"} · ${opts.cashierName ?? "พนักงาน"} · ${diffText}`,
      refType: "SHIFT_VARIANCE",
      refId: "shift-var:" + opts.id,
    });
  }
}

// งานนำเข้าข้อมูลล้มเหลวหรือสำเร็จบางส่วน → แจ้งผู้ดูแลระบบ
export async function notifyImportIssue(opts: {
  jobId: string;
  fileName: string;
  okRows: number;
  errorRows: number;
  status: "FAILED" | "PARTIAL";
}) {
  await notify({
    outletId: null,
    roles: ["HQ_ADMIN"],
    type: NotifType.FORECAST,
    severity: opts.status === "FAILED" ? Severity.CRITICAL : Severity.WARN,
    title:
      opts.status === "FAILED"
        ? `นำเข้าข้อมูลล้มเหลว: ${opts.fileName}`
        : `นำเข้าข้อมูลสำเร็จบางส่วน: ${opts.fileName}`,
    body: `สำเร็จ ${opts.okRows} แถว · ผิดพลาด ${opts.errorRows} แถว`,
    refType: "IMPORT",
    refId: "import:" + opts.jobId,
  });
}
