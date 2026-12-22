export const PERMISSIONS = [
  "master.read",
  "master.write",
  "master.delete",
  "franchise.read",
  "franchise.write",
  "purchase.read",
  "purchase.write",
  "purchase.approve",
  "purchase.receive",
  "stock.read",
  "stock.adjust",
  "lot.read",
  "dispatch.read",
  "dispatch.write",
  "dispatch.receive",
  "trip.read",
  "trip.write",
  "stockrequest.read",
  "stockrequest.write",
  "replenishment.read",
  "replenishment.write",
  "sales.read",
  "sales.write",
  "sales.void",
  "wholesale.read",
  "wholesale.write",
  "waste.read",
  "waste.write",
  "expense.read",
  "expense.write",
  "report.read",
  "report.export",
  "executive.read",
  "forecast.read",
  "forecast.generate",
  "notification.read",
  "user.read",
  "user.write",
  "user.delete",
  "audit.read",
  "admin.view",
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number];

export const ROLE_PERMISSIONS: Record<string, PermissionKey[]> = {
  HQ_ADMIN: [...PERMISSIONS],
  // ผู้บริหาร: cockpit รายงานภาพรวม + เจาะข้อมูลเพื่อตัดสินใจ (อ่านอย่างเดียว, ไม่มีเมนูปฏิบัติการ/ตั้งค่า)
  EXECUTIVE: [
    "executive.read",
    "stock.read",
    "lot.read",
    "report.read",
    "report.export",
    "forecast.read",
    "notification.read",
  ],
  NETWORK_MANAGER: [
    "master.read",
    "franchise.read",
    "purchase.read",
    "purchase.approve",
    "stock.read",
    "lot.read",
    "dispatch.read",
    "dispatch.write",
    "trip.read",
    "stockrequest.read",
    "replenishment.read",
    "sales.read",
    "wholesale.read",
    "waste.read",
    "report.read",
    "report.export",
    "forecast.read",
    "forecast.generate",
    "notification.read",
    "audit.read",
  ],
  // เจ้าหน้าที่ศูนย์กระจายสินค้า: ซื้อ/รับเข้า lot/อนุมัติใบขอ/หยิบ FEFO/รอบส่ง (ไม่ขาย)
  DC_STAFF: [
    "master.read",
    "master.write",
    "purchase.read",
    "purchase.write",
    "purchase.receive",
    "stock.read",
    "stock.adjust",
    "lot.read",
    "dispatch.read",
    "dispatch.write",
    "trip.read",
    "trip.write",
    "stockrequest.read",
    "stockrequest.write",
    "replenishment.read",
    "waste.read",
    "waste.write",
    "report.read",
    "forecast.read",
    "forecast.generate",
    "notification.read",
  ],
  STORE_MANAGER: [
    "master.read",
    "stock.read",
    "stock.adjust",
    "lot.read",
    "dispatch.read",
    "dispatch.receive",
    "trip.read",
    "stockrequest.read",
    "stockrequest.write",
    "replenishment.read",
    "replenishment.write",
    "sales.read",
    "sales.write",
    "sales.void",
    "wholesale.read",
    "wholesale.write",
    "waste.read",
    "waste.write",
    "report.read",
    "notification.read",
  ],
  CASHIER: [
    "master.read",
    "stock.read",
    "lot.read",
    "dispatch.read",
    "dispatch.receive",
    "sales.read",
    "sales.write",
    "sales.void",
    "waste.read",
    "waste.write",
    "notification.read",
  ],
  ACCOUNTANT: [
    "purchase.read",
    "stock.read",
    "lot.read",
    "expense.read",
    "expense.write",
    "report.read",
    "report.export",
    "wholesale.read",
    "notification.read",
  ],
};

export const ROLE_NAMES = Object.keys(ROLE_PERMISSIONS);

// ชื่อบทบาทที่แสดงใน UI (ไทย) — key ภายในคงเป็นอังกฤษ
export const ROLE_LABELS: Record<string, string> = {
  HQ_ADMIN: "ผู้ดูแลระบบ",
  EXECUTIVE: "ผู้บริหาร",
  NETWORK_MANAGER: "ผู้จัดการเขต",
  DC_STAFF: "เจ้าหน้าที่ DC",
  STORE_MANAGER: "ผู้จัดการร้าน",
  CASHIER: "พนักงาน",
  ACCOUNTANT: "ฝ่ายบัญชี",
};

export function roleLabel(roleName: string): string {
  return ROLE_LABELS[roleName] ?? roleName;
}

export function permissionsForRole(roleName: string): string[] {
  return ROLE_PERMISSIONS[roleName] ?? [];
}

export function hasPerm(perms: string[] | undefined, key: string): boolean {
  return !!perms && perms.includes(key);
}

// roles that see the whole network (no outlet scope)
export const GLOBAL_ROLES = ["HQ_ADMIN", "EXECUTIVE", "ACCOUNTANT"];