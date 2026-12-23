import {
  type LucideIcon,
  LayoutDashboard,
  Gauge,
  Store,
  Warehouse,
  BadgeDollarSign,
  PackageSearch,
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
  Clock,
  FileText,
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
    key: "/executive/warehouse",
    label: "ภาพรวมคลังสินค้า",
    icon: Warehouse,
    perm: "executive.read",
    section: "ภาพรวม",
    roles: ["HQ_ADMIN", "EXECUTIVE"],
  },
  {
    key: "/executive",
    label: "ภาพรวมเครือข่าย",
    icon: Gauge,
    perm: "executive.read",
    section: "ภาพรวม",
    roles: ["HQ_ADMIN", "EXECUTIVE"],
  },
  {
    key: "/executive/stores",
    label: "ภาพรวมสาขา",
    icon: Store,
    perm: "executive.read",
    section: "ภาพรวม",
    roles: ["HQ_ADMIN", "EXECUTIVE"],
  },
  {
    key: "/executive/finance",
    label: "การเงินและกำไร",
    icon: BadgeDollarSign,
    perm: "executive.read",
    section: "วิเคราะห์",
    roles: ["HQ_ADMIN", "EXECUTIVE"],
  },
  {
    key: "/executive/products",
    label: "สินค้าและต้นทุน",
    icon: PackageSearch,
    perm: "executive.read",
    section: "วิเคราะห์",
    roles: ["HQ_ADMIN", "EXECUTIVE"],
  },
  {
    key: "/executive/waste",
    label: "ของเสียและใกล้หมดอายุ",
    icon: Trash2,
    perm: "executive.read",
    section: "วิเคราะห์",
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
    key: "/sales",
    label: "ประวัติบิลขาย",
    icon: FileText,
    perm: "sales.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: ["HQ_ADMIN", "ACCOUNTANT"],
  },
  {
    key: "/shifts",
    label: "ประวัติกะเงินสด",
    icon: Clock,
    perm: "shift.read",
    section: "ปฏิบัติการ",
    ops: true,
    roles: ["HQ_ADMIN", "ACCOUNTANT"],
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
      "ACCOUNTANT",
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
  "/waste": {
    NETWORK_MANAGER: "รายงานของเสีย",
    CASHIER: "บันทึกของเสีย",
    ACCOUNTANT: "รายงานของเสีย",
  },
  "/approvals": {
    HQ_ADMIN: "งานและการอนุมัติ",
    NETWORK_MANAGER: "อนุมัติและติดตามงาน",
    DC_STAFF: "คิวงานคลัง",
    STORE_MANAGER: "อนุมัติกะและติดตามส่ง",
  },
};
import type { ViewKind } from "@/lib/outletStore";

const ACCOUNTANT_HIDDEN_BY_VIEW: Record<ViewKind, string[]> = {
  all: [],
  dc: ["/sales", "/wholesale", "/shifts"],
  region: ["/receiving"],
  store: ["/receiving"],
};

const ACCOUNTANT_LABELS_BY_VIEW: Record<ViewKind, Record<string, string>> = {
  all: {},
  dc: {
    "/": "ภาพรวมต้นทุนคลัง",
    "/receiving": "ต้นทุนจัดซื้อ (PO)",
    "/stock": "สต๊อกคลัง",
    "/waste": "ของเสียคลัง",
    "/expenses": "รายจ่ายคลัง",
  },
  region: {
    "/": "สรุปการเงินเขต",
    "/stock": "สต๊อกในเขต",
    "/waste": "ของเสียในเขต",
    "/expenses": "รายจ่ายเขต",
  },
  store: {
    "/": "กระทบยอดสาขา",
    "/stock": "สต๊อกสาขา",
    "/waste": "ของเสียสาขา",
    "/expenses": "รายจ่ายสาขา",
  },
};

export function navigation(
  role: string,
  permissions: string[],
  full: boolean,
  viewKind: ViewKind = "all",
) {
  const hidden =
    role === "ACCOUNTANT" ? ACCOUNTANT_HIDDEN_BY_VIEW[viewKind] : [];
  const viewNames =
    role === "ACCOUNTANT" ? ACCOUNTANT_LABELS_BY_VIEW[viewKind] : {};
  return NAV.filter(
    (n) =>
      (!n.perm || permissions.includes(n.perm)) &&
      (!n.roles || n.roles.includes(role)) &&
      (!n.ops || role !== "HQ_ADMIN" || full) &&
      !hidden.includes(n.key),
  ).map((n) => ({
    ...n,
    label: viewNames[n.key] ?? names[n.key]?.[role] ?? n.label.trim(),
  }));
}
