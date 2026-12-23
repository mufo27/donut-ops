"use client";
import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  LayoutDashboard,
  ShoppingCart,
  Truck,
  Boxes,
  Database,
  Settings,
  Bell,
  ChevronDown,
  LogOut,
  Store,
  Warehouse,
  PackageCheck,
  CalendarClock,
  RefreshCw,
  CircleDot,
  Menu,
  X,
  Globe,
  Gauge,
  Tag,
  History,
  ClipboardList,
  Trash2,
  Receipt,
  Code2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ModeToggle } from "@/components/mode-toggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { hasPerm, roleLabel } from "@/lib/rbac";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { setOutlet } from "@/lib/outletStore";
import { useAdminFull, setAdminFull } from "@/lib/adminMode";
import { Switch } from "@/components/ui/switch";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";

type NavItem = {
  key: string;
  label: string;
  icon: any;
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
    roles: ["HQ_ADMIN", "STORE_MANAGER", "ACCOUNTANT"],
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
    label: "ของเสีย (Waste)",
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
    key: "/notifications",
    label: "การแจ้งเตือน",
    icon: Bell,
    perm: "notification.read",
    section: "ข้อมูล & ระบบ",
  },
  {
    key: "/api-docs",
    label: "API Docs (Swagger)",
    icon: Code2,
    perm: "admin.view",
    section: "ข้อมูล & ระบบ",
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

export default function AppShell({
  user,
  children,
}: {
  user: {
    name: string;
    roleName: string;
    outletId: string | null;
    outletName: string | null;
    region: string | null;
    scopeOutlets: string[] | null;
    permissions: string[];
  };
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const fullMode = useAdminFull();
  const isAdmin = user.roleName === "HQ_ADMIN";
  // ตัวย่อจากชื่อ + สกุล (เช่น "วิไล จันทะคัด" → "วจ")
  const initials = (() => {
    const parts = (user.name || "").trim().split(/\s+/).filter(Boolean);
    const s = `${parts[0]?.[0] ?? ""}${parts[1]?.[0] ?? ""}`;
    return s || "ผู้";
  })();
  const place =
    user.outletName ?? (user.region ? `โซน${user.region}` : "ทั้งเครือข่าย");
  const identity = `${roleLabel(user.roleName)} · ${place}`;

  const items = NAV.filter((n) => {
    if (n.perm && !hasPerm(user.permissions, n.perm)) return false;
    if (n.roles && !n.roles.includes(user.roleName)) return false; // role-based menu allowlist
    if (n.ops && user.roleName === "HQ_ADMIN" && !fullMode) return false; // แอดมินโหมด curated ซ่อนเมนูปฏิบัติการ
    return true;
  });
  const sections = [...new Set(items.map((i) => i.section))];

  const { data: unread } = useQuery({
    queryKey: ["unread-count"],
    queryFn: () => api<{ count: number }>("/notifications/unread-count"),
    refetchInterval: 20000,
  });
  const unreadCount = unread?.count ?? 0;

  const { data: mine } = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
  });
  const outlets = mine?.outlets ?? [];
  const isGlobal = user.scopeOutlets === null;
  const canSwitch = isGlobal || outlets.length > 1;
  const current = useOutlet();
  useEffect(() => {
    if (!mine) return;
    const ids = mine.outlets.map((o: any) => o.id);
    if (isGlobal) {
      // global: อนุญาตค่า null = ภาพรวมทั้งเครือข่าย (ค่าเริ่มต้น)
      if (current === null || ids.includes(current)) return;
      setOutlet(null);
      return;
    }
    // scoped: ต้องเป็นสาขาจริงในสิทธิ์เสมอ
    if (current && ids.includes(current)) return;
    const pick =
      user.outletId && ids.includes(user.outletId)
        ? user.outletId
        : (outlets[0]?.id ?? null);
    setOutlet(pick);
  }, [mine, user.outletId, current, isGlobal]);

  const curOutlet = outlets.find((o: any) => o.id === current);

  const isActive = (key: string) =>
    key === "/" ? pathname === "/" : pathname.startsWith(key);

  const Sidebar = (
    <aside className="flex h-full w-[250px] flex-col border-r bg-card">
      <div className="px-4 py-4">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Store className="h-5 w-5" />
          </span>
          <span className="font-semibold tracking-tight">BranchFlow</span>
        </div>
        {canSwitch ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="mt-4 flex w-full items-center gap-2.5 rounded-lg border p-2 text-left hover:bg-muted transition-colors">
                <span className="grid h-6 w-6 place-items-center rounded-md bg-muted text-[11px] font-semibold">
                  DD
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium leading-tight">
                    {curOutlet?.name ?? "ทุกสาขา (เครือข่าย)"}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">
                    {curOutlet
                      ? curOutlet.type === "DISTRIBUTION_CENTER"
                        ? "ศูนย์กระจายสินค้า"
                        : "Food & Beverage"
                      : "ภาพรวมทั้งระบบ"}{" "}
                    · เลือกสาขา
                  </span>
                </span>
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-56">
              <DropdownMenuLabel>เลือกสาขา / ศูนย์กระจายสินค้า</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {isGlobal && (
                <DropdownMenuItem
                  onClick={() => {
                    setOutlet(null);
                    toast.success("ดูภาพรวมทั้งเครือข่าย", {
                      description: "ทุกหน้าจะแสดงข้อมูลของทุกสาขารวมกัน",
                    });
                  }}
                >
                  <Globe />
                  <span className="truncate">ทุกสาขา (เครือข่าย)</span>
                  {current === null && (
                    <span className="ml-auto text-xs text-muted-foreground">
                      ปัจจุบัน
                    </span>
                  )}
                </DropdownMenuItem>
              )}
              {isGlobal && <DropdownMenuSeparator />}
              {outlets.map((o: any) => (
                <DropdownMenuItem
                  key={o.id}
                  onClick={() => {
                    setOutlet(o.id);
                    toast.success(`เปลี่ยนเป็น “${o.name}” แล้ว`, {
                      description: "แดชบอร์ดและข้อมูลทุกหน้าจะแสดงตามสาขานี้",
                    });
                  }}
                >
                  {o.type === "DISTRIBUTION_CENTER" ? <Warehouse /> : <Store />}
                  <span className="truncate">{o.name}</span>
                  {o.id === current && (
                    <span className="ml-auto text-xs text-muted-foreground">
                      ปัจจุบัน
                    </span>
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <div className="mt-4 flex w-full items-center gap-2.5 rounded-lg border p-2">
            <span className="grid h-6 w-6 place-items-center rounded-md bg-muted text-[11px] font-semibold">
              DD
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium leading-tight">
                {curOutlet?.name ?? "BranchFlow"}
              </span>
              <span className="block truncate text-[11px] text-muted-foreground">
                สาขาของคุณ
              </span>
            </span>
            <CircleDot className="h-3.5 w-3.5 text-muted-foreground/60" />
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 pb-2">
        {sections.map((sec) => (
          <div key={sec} className="mb-3">
            <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              {sec}
            </p>
            {items
              .filter((i) => i.section === sec)
              .map((i) => {
                const Icon = i.icon;
                const on = isActive(i.key);
                return (
                  <button
                    key={i.key}
                    onClick={() => {
                      router.push(i.key);
                      setOpen(false);
                    }}
                    className={`mb-0.5 flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors ${on ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`}
                  >
                    <Icon className="h-[17px] w-[17px]" />
                    <span className="flex-1 text-left">{i.label}</span>
                    {i.key === "/notifications" && unreadCount > 0 && (
                      <Badge
                        variant="secondary"
                        className="h-5 px-1.5 text-[10px]"
                      >
                        {unreadCount}
                      </Badge>
                    )}
                  </button>
                );
              })}
          </div>
        ))}
      </nav>

      {isAdmin && (
        <div className="px-3 pb-1">
          <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-[12.5px]">
            <span className="text-muted-foreground">โหมดเต็มรูปแบบ</span>
            <Switch checked={fullMode} onCheckedChange={setAdminFull} />
          </label>
        </div>
      )}
      <div className="border-t p-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex w-full items-center gap-2.5 rounded-lg p-1.5 hover:bg-muted transition-colors text-left">
              <Avatar className="h-8 w-8">
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium">
                  {user.name}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {identity}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-muted-foreground" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuLabel className="font-normal">
              <span className="block text-sm">{user.name}</span>
              <span className="block text-xs text-muted-foreground">
                {identity}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => router.push("/notifications")}>
              <Bell /> การแจ้งเตือน
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="text-destructive"
            >
              <LogOut /> ออกจากระบบ
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <div className="hidden lg:block">{Sidebar}</div>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <div className="absolute left-0 top-0 h-full">{Sidebar}</div>
        </div>
      )}
      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 items-center gap-3 border-b bg-card px-4">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </Button>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>BranchFlow</span>
            <ChevronDown className="h-3.5 w-3.5 -rotate-90" />
            <span className="font-medium text-foreground">
              {curOutlet?.name ?? "ทุกสาขา"}
            </span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="relative text-muted-foreground"
              onClick={() => router.push("/notifications")}
            >
              <Bell />
              {unreadCount > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-brand-red ring-2 ring-card" />
              )}
            </Button>
            <ModeToggle />
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-[1240px] p-5 lg:p-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
