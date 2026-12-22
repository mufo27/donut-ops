export const PERMISSIONS = [
  "master.read",
  "master.write",
  "master.delete",
  "franchise.read",
  "franchise.write",
  "recipe.read",
  "recipe.write",
  "purchase.read",
  "purchase.write",
  "purchase.approve",
  "purchase.receive",
  "stock.read",
  "stock.adjust",
  "production.read",
  "production.write",
  "dispatch.read",
  "dispatch.write",
  "dispatch.receive",
  "stockrequest.read",
  "stockrequest.write",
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
    "dispatch.read",
    "dispatch.write",
    "stockrequest.read",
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
  HUB_PRODUCTION: [
    "master.read",
    "master.write",
    "recipe.read",
    "recipe.write",
    "purchase.read",
    "purchase.write",
    "purchase.receive",
    "stock.read",
    "stock.adjust",
    "production.read",
    "production.write",
    "dispatch.read",
    "dispatch.write",
    "stockrequest.read",
    "stockrequest.write",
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
    "dispatch.read",
    "dispatch.receive",
    "stockrequest.read",
    "stockrequest.write",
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
  HUB_PRODUCTION: "ฝ่ายผลิต",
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
