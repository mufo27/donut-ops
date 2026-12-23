import {
  type LucideIcon,
  LayoutDashboard,
  Gauge,
  ShoppingCart,
  Truck,
  ClipboardList,
  CircleDot,
  PackageCheck,
  CalendarClock,
  RefreshCw,
  Boxes,
  Trash2,
  Database,
  Tag,
  Receipt,
  History,
  ClipboardCheck,
  Bell,
  Code2,
  Settings,
} from "lucide-react";
type NavItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  perm?: string;
  section: string;
  ops?: boolean;
  roles?: string[];
};
// roles = allowlist บทบาทที่ควรเห็นเมนูนี้ (ถ้าไม่ระบุ = ดูตาม permission อย่างเดียว)
const NAV: NavItem[] = [
  {
    key: "/",
    label: "แดชบอร์ด",
    icon: LayoutDashboard,
    section: "ภาพรวม",
    roles: [
      "HQ_ADMIN",
      "NETWORK_MANAGER",
      "DC_STAFF",
      "STORE_MANAGER",
      "CASHIER",
      "ACCOUNTANT",
    ],
  },
  {
    key: "/executive",
    label: "ภาพรวมผู้บริหาร",
    icon: Gauge,
    perm: "executive.read",
    section: "ภาพรวม",
    roles: ["HQ_ADMIN", "EXECUTIVE"],
  },
  {
    key: "/pos",
    label: "ขาย / POS",
    icon: ShoppingCart,
    perm: "sales.write",
    section: "ปฏิบัติการ",
    ops: true,
    roles: ["HQ_ADMIN", "STORE_MANAGER", "CASHIER"],
  },
  {
    key: "/dispatch",
    label: "ส่งสินค้า ",
    icon: Truck,
    perm: "dispatch.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: [
      "HQ_ADMIN",
      "NETWORK_MANAGER",
      "DC_STAFF",
      "STORE_MANAGER",
      "CASHIER",
    ],
  },
  {
    key: "/stock-requests",
    label: "สั่งสินค้า",
    icon: ClipboardList,
    perm: "stockrequest.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: ["HQ_ADMIN", "NETWORK_MANAGER", "DC_STAFF", "STORE_MANAGER"],
  },
  {
    key: "/wholesale",
    label: "ขายส่ง",
    icon: CircleDot,
    perm: "wholesale.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: ["HQ_ADMIN", "NETWORK_MANAGER", "STORE_MANAGER", "ACCOUNTANT"],
  },
  {
    key: "/receiving",
    label: "รับเข้าสินค้า",
    icon: PackageCheck,
    perm: "purchase.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: ["HQ_ADMIN", "DC_STAFF", "NETWORK_MANAGER", "ACCOUNTANT"],
  },
  {
    key: "/trips",
    label: "รอบส่ง",
    icon: CalendarClock,
    perm: "trip.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: ["HQ_ADMIN", "NETWORK_MANAGER", "DC_STAFF", "STORE_MANAGER"],
  },
  {
    key: "/replenishment",
    label: "เติมสต๊อก",
    icon: RefreshCw,
    perm: "replenishment.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: ["HQ_ADMIN", "NETWORK_MANAGER", "DC_STAFF", "STORE_MANAGER"],
  },
  {
    key: "/stock",
    label: "สต๊อก",
    icon: Boxes,
    perm: "stock.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: [
      "HQ_ADMIN",
      "NETWORK_MANAGER",
      "DC_STAFF",
      "STORE_MANAGER",
      "CASHIER",
      "ACCOUNTANT",
    ],
  },
  {
    key: "/waste",
    label: "ของเสีย",
    icon: Trash2,
    perm: "waste.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: [
      "HQ_ADMIN",
      "NETWORK_MANAGER",
      "DC_STAFF",
      "STORE_MANAGER",
      "CASHIER",
    ],
  },
  {
    key: "/master",
    label: "ข้อมูลหลัก",
    icon: Database,
    perm: "master.read",
    section: "ข้อมูล & ระบบ",
    roles: ["HQ_ADMIN", "DC_STAFF"],
  },
  {
    key: "/promotions",
    label: "โปรโมชั่น & ราคา",
    icon: Tag,
    perm: "master.write",
    section: "ข้อมูล & ระบบ",
    roles: ["HQ_ADMIN"],
  },
  {
    key: "/expenses",
    label: "รายจ่าย",
    icon: Receipt,
    perm: "expense.read",
    section: "ข้อมูล & ระบบ",
    roles: ["HQ_ADMIN", "ACCOUNTANT"],
  },
  {
    key: "/audit",
    label: "ประวัติกิจกรรม",
    icon: History,
    perm: "audit.read",
    section: "ข้อมูล & ระบบ",
    roles: ["HQ_ADMIN", "NETWORK_MANAGER"],
  },
  {
    key: "/approvals",
    label: "งานและการอนุมัติ",
    icon: ClipboardCheck,
    section: "ข้อมูล & ระบบ",
    roles: ["HQ_ADMIN", "NETWORK_MANAGER", "DC_STAFF", "STORE_MANAGER"],
  },
  {
    key: "/notifications",
    label: "การแจ้งเตือน",
    icon: Bell,
    perm: "notification.read",
    section: "ข้อมูล & ระบบ",
  },
  {
    key: "/api-docs",
    label: "เอกสาร API",
    icon: Code2,
    perm: "admin.view",
    section: "เครื่องมือผู้ดูแล",
    roles: ["HQ_ADMIN"],
  },
  {
    key: "/settings",
    label: "ตั้งค่า / ผู้ใช้",
    icon: Settings,
    perm: "user.read",
    section: "ข้อมูล & ระบบ",
    roles: ["HQ_ADMIN"],
  },
];

const names: Record<string, Record<string, string>> = {
  "/": {
    HQ_ADMIN: "แดชบอร์ดระบบ",
    NETWORK_MANAGER: "ภาพรวมเขต",
    STORE_MANAGER: "ภาพรวมร้าน",
    DC_STAFF: "ภาพรวมคลัง",
    ACCOUNTANT: "ภาพรวมการเงิน",
    CASHIER: "ภาพรวมกะ",
  },
  "/dispatch": {
    HQ_ADMIN: "จัดส่งสินค้า",
    DC_STAFF: "จัดส่งสินค้า",
    NETWORK_MANAGER: "ติดตามการจัดส่ง",
    STORE_MANAGER: "ตรวจรับสินค้า",
    CASHIER: "ตรวจรับสินค้า",
  },
  "/receiving": {
    DC_STAFF: "จัดซื้อและรับเข้า",
    NETWORK_MANAGER: "อนุมัติใบสั่งซื้อ",
    ACCOUNTANT: "ต้นทุนจัดซื้อ",
  },
  "/stock-requests": {
    DC_STAFF: "คำขอจากสาขา",
    NETWORK_MANAGER: "คำขอในเขต",
    STORE_MANAGER: "ขอสินค้าเข้าร้าน",
    HQ_ADMIN: "คำขอสินค้า",
  },
  "/trips": {
    DC_STAFF: "จัดการรอบส่ง",
    NETWORK_MANAGER: "ติดตามรอบส่ง",
    STORE_MANAGER: "รอบส่งเข้าร้าน",
  },
  "/replenishment": {
    DC_STAFF: "แผนเติมสินค้า",
    NETWORK_MANAGER: "ติดตามการเติมสินค้า",
    STORE_MANAGER: "ตั้งค่าการเติมสินค้า",
  },
  "/stock": {
    DC_STAFF: "สต๊อกคลัง",
    STORE_MANAGER: "สต๊อกร้าน",
    NETWORK_MANAGER: "สต๊อกในเขต",
    CASHIER: "เช็กสินค้า",
  },
  "/wholesale": { ACCOUNTANT: "รายได้ขายส่ง", NETWORK_MANAGER: "รายงานขายส่ง" },
  "/waste": { NETWORK_MANAGER: "รายงานของเสีย", CASHIER: "บันทึกของเสีย" },
  "/approvals": {
    HQ_ADMIN: "งานและการอนุมัติ",
    NETWORK_MANAGER: "อนุมัติและติดตามงาน",
    DC_STAFF: "คิวงานคลัง",
    STORE_MANAGER: "อนุมัติกะและติดตามส่ง",
  },
};
export function navigation(role: string, permissions: string[], full: boolean) {
  return NAV.filter(
    (n) =>
      (!n.perm || permissions.includes(n.perm)) &&
      (!n.roles || n.roles.includes(role)) &&
      (!n.ops || role !== "HQ_ADMIN" || full),
  ).map((n) => ({ ...n, label: names[n.key]?.[role] ?? n.label.trim() }));
}
