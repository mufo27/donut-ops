"use client";
import { queryFailure } from "@/components/QueryStatus";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Bell,
  CheckCheck,
  Package,
  AlertTriangle,
  Boxes,
  TrendingUp,
  Truck,
  FileText,
  ClipboardCheck,
  CalendarDays,
  ArrowUpRight,
  Check,
  Clock,
  RefreshCw,
  Upload,
  PackageCheck,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { navigation } from "@/lib/navigation";
import { cn, dt } from "@/lib/utils";
import { toast } from "sonner";
import { useMemo, useState } from "react";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";
import { SearchInput, useSearch } from "@/components/Search";

type Notif = {
  id: string;
  type: string;
  severity?: string;
  refType?: string | null;
  refId?: string | null;
  title: string;
  body?: string | null;
  channel?: string;
  createdAt: string;
  read: boolean;
};

type Category =
  | "ALL"
  | "DO_PENDING"
  | "DO_VARIANCE"
  | "PO_PENDING"
  | "PO_APPROVED"
  | "SR_PENDING"
  | "REPLENISH"
  | "LOW_STOCK"
  | "EXPIRING"
  | "SHIFT"
  | "IMPORT"
  | "FORECAST";

type NotifMeta = {
  icon: typeof Bell;
  label: string;
  badgeVariant: "destructive" | "warning" | "secondary" | "success" | "muted";
  borderClass: string;
  iconClass: string;
  dotClass: string;
  actionLabel?: string;
  href?: string;
};

function getCategory(n: Notif): Category | "OTHER" {
  if (n.refType === "IMPORT") return "IMPORT";
  if (n.refType === "SHIFT_CLOSED" || n.refType === "SHIFT_VARIANCE")
    return "SHIFT";
  if (n.refType === "DO_VARIANCE") return "DO_VARIANCE";
  if (n.refType === "PO_APPROVED") return "PO_APPROVED";
  if (
    n.refType === "SR_RESULT" ||
    n.refType === "SR_AUTO" ||
    n.type === "REPLENISH"
  )
    return "REPLENISH";
  if (n.type === "PO_PENDING" && n.refType === "STOCK_REQUEST")
    return "SR_PENDING";
  if (n.type === "PO_PENDING") return "PO_PENDING";
  if (n.type === "EXPIRING") return "EXPIRING";
  if (n.type === "LOW_STOCK") return "LOW_STOCK";
  if (n.type === "DO_PENDING") return "DO_PENDING";
  if (n.type === "FORECAST") return "FORECAST";
  return "OTHER";
}

function getMeta(n: Notif): NotifMeta {
  if (n.refType === "IMPORT") {
    return {
      icon: Upload,
      label: "นำเข้าข้อมูล",
      badgeVariant: n.severity === "CRITICAL" ? "destructive" : "warning",
      borderClass:
        n.severity === "CRITICAL" ? "border-l-destructive" : "border-l-warning",
      iconClass:
        n.severity === "CRITICAL"
          ? "bg-destructive/12 text-destructive"
          : "bg-warning/15 text-warning",
      dotClass: n.severity === "CRITICAL" ? "bg-destructive" : "bg-warning",
      actionLabel: "ตรวจข้อมูลหลัก",
      href: "/master",
    };
  }
  if (n.refType === "SHIFT_VARIANCE") {
    return {
      icon: Clock,
      label: "กะมีผลต่าง",
      badgeVariant: "warning",
      borderClass: "border-l-warning",
      iconClass: "bg-warning/15 text-warning",
      dotClass: "bg-warning",
      actionLabel: "ดูกะเงินสด",
      href: "/shifts",
    };
  }
  if (n.refType === "SHIFT_CLOSED") {
    return {
      icon: Clock,
      label: "กะรอตรวจสอบ",
      badgeVariant: n.severity === "WARN" ? "warning" : "secondary",
      borderClass:
        n.severity === "WARN" ? "border-l-warning" : "border-l-primary",
      iconClass:
        n.severity === "WARN"
          ? "bg-warning/15 text-warning"
          : "bg-primary/10 text-primary",
      dotClass: n.severity === "WARN" ? "bg-warning" : "bg-primary",
      actionLabel: "ตรวจ/อนุมัติกะ",
      href: "/pos",
    };
  }
  if (n.refType === "DO_VARIANCE") {
    return {
      icon: AlertTriangle,
      label: "ตรวจรับมีผลต่าง",
      badgeVariant: "warning",
      borderClass: "border-l-warning",
      iconClass: "bg-warning/15 text-warning",
      dotClass: "bg-warning",
      actionLabel: "ดูใบส่งสินค้า",
      href: "/dispatch",
    };
  }
  if (n.refType === "PO_APPROVED") {
    return {
      icon: PackageCheck,
      label: "PO รอรับเข้า",
      badgeVariant: "secondary",
      borderClass: "border-l-primary",
      iconClass: "bg-primary/10 text-primary",
      dotClass: "bg-primary",
      actionLabel: "ไปรับเข้า",
      href: "/receiving",
    };
  }
  if (n.refType === "SR_RESULT") {
    const rejected = n.severity === "WARN";
    return {
      icon: FileText,
      label: rejected ? "ใบขอถูกปฏิเสธ" : "ใบขออนุมัติแล้ว",
      badgeVariant: rejected ? "warning" : "success",
      borderClass: rejected ? "border-l-warning" : "border-l-success",
      iconClass: rejected
        ? "bg-warning/15 text-warning"
        : "bg-success/12 text-success",
      dotClass: rejected ? "bg-warning" : "bg-success",
      actionLabel: "ดูใบขอสินค้า",
      href: "/stock-requests",
    };
  }
  if (n.refType === "SR_AUTO" || n.type === "REPLENISH") {
    return {
      icon: RefreshCw,
      label: "เติมสต๊อกอัตโนมัติ",
      badgeVariant: "secondary",
      borderClass: "border-l-primary",
      iconClass: "bg-primary/10 text-primary",
      dotClass: "bg-primary",
      actionLabel: "ดูใบขอสินค้า",
      href: "/stock-requests",
    };
  }
  if (n.type === "EXPIRING") {
    return {
      icon: AlertTriangle,
      label: "ใกล้หมดอายุ",
      badgeVariant: "destructive",
      borderClass: "border-l-destructive",
      iconClass: "bg-destructive/12 text-destructive",
      dotClass: "bg-destructive",
      actionLabel: "ดูล็อตสินค้า",
      href: "/stock",
    };
  }
  if (n.type === "LOW_STOCK") {
    return {
      icon: Boxes,
      label: "ใกล้หมด",
      badgeVariant: "warning",
      borderClass: "border-l-warning",
      iconClass: "bg-warning/15 text-warning",
      dotClass: "bg-warning",
      actionLabel: "เติมสต๊อก",
      href: "/replenishment",
    };
  }
  if (n.type === "DO_PENDING") {
    return {
      icon: Truck,
      label: "รอตรวจรับ (DO)",
      badgeVariant: "secondary",
      borderClass: "border-l-primary",
      iconClass: "bg-primary/10 text-primary",
      dotClass: "bg-primary",
      actionLabel: "ไปตรวจรับ",
      href: "/dispatch",
    };
  }
  if (n.type === "PO_PENDING" && n.refType === "STOCK_REQUEST") {
    return {
      icon: FileText,
      label: "ใบขอสินค้า (SR)",
      badgeVariant: "warning",
      borderClass: "border-l-warning",
      iconClass: "bg-warning/15 text-warning",
      dotClass: "bg-warning",
      actionLabel: "พิจารณาใบขอ",
      href: "/stock-requests",
    };
  }
  if (n.type === "PO_PENDING") {
    return {
      icon: ClipboardCheck,
      label: "รออนุมัติ (PO)",
      badgeVariant: "warning",
      borderClass: "border-l-warning",
      iconClass: "bg-warning/15 text-warning",
      dotClass: "bg-warning",
      actionLabel: "อนุมัติใบสั่งซื้อ",
      href: "/receiving",
    };
  }
  if (n.type === "FORECAST") {
    return {
      icon: TrendingUp,
      label: "พยากรณ์",
      badgeVariant: "success",
      borderClass: "border-l-success",
      iconClass: "bg-success/12 text-success",
      dotClass: "bg-success",
      actionLabel: "ดูรายงาน",
      href: "/executive",
    };
  }
  return {
    icon: Package,
    label: n.type,
    badgeVariant: "muted",
    borderClass: "border-l-muted-foreground/40",
    iconClass: "bg-muted text-muted-foreground",
    dotClass: "bg-muted-foreground",
  };
}

function getDateGroup(iso: string): string {
  const now = new Date();
  const d = new Date(iso);
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startTarget = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round(
    (startToday.getTime() - startTarget.getTime()) / 86400000,
  );
  if (diffDays <= 0) return "วันนี้";
  if (diffDays === 1) return "เมื่อวาน";
  return "ก่อนหน้านี้";
}

function formatTime(iso: string, group: string): string {
  if (group === "ก่อนหน้านี้") return dt(iso);
  return new Date(iso).toLocaleTimeString("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

const TAB_LABELS: Record<Category, string> = {
  ALL: "ทั้งหมด",
  DO_PENDING: "รอตรวจรับ (DO)",
  DO_VARIANCE: "ตรวจรับมีผลต่าง",
  PO_PENDING: "รออนุมัติ (PO)",
  PO_APPROVED: "PO รอรับเข้า",
  SR_PENDING: "ใบขอสินค้า (SR)",
  REPLENISH: "อัปเดตใบขอ",
  LOW_STOCK: "ใกล้หมด",
  EXPIRING: "ใกล้หมดอายุ",
  SHIFT: "กะเงินสด",
  IMPORT: "นำเข้าข้อมูล",
  FORECAST: "พยากรณ์",
};

const ROLE_CATEGORIES: Record<string, Category[]> = {
  HQ_ADMIN: ["ALL", "IMPORT"],
  EXECUTIVE: ["ALL", "PO_PENDING", "FORECAST"],
  NETWORK_MANAGER: [
    "ALL",
    "PO_PENDING",
    "DO_VARIANCE",
    "LOW_STOCK",
    "EXPIRING",
  ],
  DC_STAFF: [
    "ALL",
    "SR_PENDING",
    "PO_APPROVED",
    "DO_VARIANCE",
    "LOW_STOCK",
    "EXPIRING",
  ],
  STORE_MANAGER: [
    "ALL",
    "DO_PENDING",
    "SHIFT",
    "REPLENISH",
    "LOW_STOCK",
    "EXPIRING",
  ],
  CASHIER: ["ALL", "DO_PENDING"],
  ACCOUNTANT: ["ALL", "SHIFT"],
};

const ROLE_SUBTITLES: Record<string, string> = {
  HQ_ADMIN: "แจ้งเตือนงานระบบและการนำเข้าข้อมูลหลักสำหรับผู้ดูแลระบบ",
  EXECUTIVE: "รายการใบสั่งซื้อที่รอการอนุมัติจากผู้บริหารและสรุปพยากรณ์",
  NETWORK_MANAGER: "ใบสั่งซื้อรออนุมัติและแจ้งเตือนสต๊อก/การจัดส่งภายในเขตที่ดูแล",
  DC_STAFF: "คำขอสินค้าจากสาขา, PO พร้อมรับเข้า, ส่วนต่างจัดส่ง และสต๊อกคลัง DC",
  STORE_MANAGER: "สินค้าเข้าสาขา, กะเงินสดรอตรวจสอบ, อัปเดตใบขอ และสต๊อกประจำร้าน",
  CASHIER: "รายการสินค้าจากศูนย์กระจายสินค้าที่รอตรวจรับหน้าร้าน",
  ACCOUNTANT: "แจ้งเตือนกะเงินสดที่มีผลต่างเพื่อการกระทบยอดและตรวจสอบบัญชี",
};

const KPI_META: Record<
  Exclude<Category, "ALL">,
  { label: string; sub: string; dotClass: string; danger?: boolean }
> = {
  DO_PENDING: {
    label: "รอตรวจรับ (DO)",
    sub: "จากศูนย์กระจายสินค้า",
    dotClass: "bg-primary",
  },
  DO_VARIANCE: {
    label: "ตรวจรับมีผลต่าง",
    sub: "สาขารับไม่ครบ/เสียหาย",
    dotClass: "bg-warning",
  },
  PO_PENDING: {
    label: "รออนุมัติ (PO)",
    sub: "ใบสั่งซื้อรอพิจารณา",
    dotClass: "bg-warning",
  },
  PO_APPROVED: {
    label: "PO รอรับเข้า",
    sub: "อนุมัติแล้วพร้อมรับล็อต",
    dotClass: "bg-primary",
  },
  SR_PENDING: {
    label: "ใบขอสินค้า (SR)",
    sub: "รอพิจารณาจาก DC",
    dotClass: "bg-warning",
  },
  REPLENISH: {
    label: "อัปเดตใบขอ",
    sub: "ผลอนุมัติและร่างอัตโนมัติ",
    dotClass: "bg-primary",
  },
  LOW_STOCK: {
    label: "สินค้าใกล้หมด",
    sub: "ต่ำกว่าจุดเติมสต๊อก",
    dotClass: "bg-warning",
  },
  EXPIRING: {
    label: "ใกล้หมดอายุ",
    sub: "ควรจัดการ FEFO ก่อน",
    dotClass: "bg-destructive",
    danger: true,
  },
  SHIFT: {
    label: "กะเงินสด",
    sub: "ปิดกะรอตรวจ/มีผลต่าง",
    dotClass: "bg-warning",
  },
  IMPORT: {
    label: "งานนำเข้าข้อมูล",
    sub: "ล้มเหลวหรือบางส่วน",
    dotClass: "bg-destructive",
    danger: true,
  },
  FORECAST: {
    label: "พยากรณ์",
    sub: "ข้อมูลวิเคราะห์เครือข่าย",
    dotClass: "bg-success",
  },
};

const EMPTY_NOTIFICATIONS: Notif[] = [];

export default function NotificationsPage() {
  const { data: session } = useSession();
  const role = session?.user?.roleName ?? "";
  const perms = session?.user?.permissions;
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [category, setCategory] = useState<Category>("ALL");
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [groupByDate, setGroupByDate] = useState(true);

  const allowedRoutes = useMemo(
    () => new Set(navigation(role, perms ?? []).map((n) => n.key)),
    [role, perms],
  );

  const allQueryState = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api<Notif[]>("/notifications"),
  });
  const { data: all = EMPTY_NOTIFICATIONS, isLoading } = allQueryState;

  const unread = useMemo(() => all.filter((n) => !n.read), [all]);
  const unreadCount = unread.length;

  const visibleTabs = useMemo(() => {
    const baseCats = ROLE_CATEGORIES[role] ?? ["ALL"];
    const present = new Set(all.map((n) => getCategory(n)));
    const merged = [...baseCats];
    for (const c of present) {
      if (c !== "OTHER" && !merged.includes(c)) merged.push(c);
    }
    return merged.map((id) => ({ id, label: TAB_LABELS[id] }));
  }, [role, all]);

  const base = useMemo(
    () =>
      all.filter((n) => {
        if (onlyUnread && n.read) return false;
        if (category !== "ALL" && getCategory(n) !== category) return false;
        return true;
      }),
    [all, onlyUnread, category],
  );

  const search = useSearch(
    base,
    (n: Notif) => `${n.title} ${n.body ?? ""} ${n.refId ?? ""}`,
  );
  const rows = search.rows;
  const pg = usePagination(rows, 15, `${search.q}|${category}|${onlyUnread}`);

  const readAll = useMutation({
    mutationFn: () =>
      api("/notifications/read-all", { method: "POST", body: "{}" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["unread-count"] });
      toast.success("ทำเครื่องหมายอ่านทั้งหมดแล้ว");
    },
  });

  const readOne = useMutation({
    mutationFn: (id: string) =>
      api(`/notifications/${id}/read`, { method: "POST", body: "{}" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["unread-count"] });
      toast.success("ทำเครื่องหมายว่าอ่านแล้ว");
    },
  });

  const kpis = useMemo(() => {
    const roleCats = (ROLE_CATEGORIES[role] ?? ["ALL"]).filter(
      (c): c is Exclude<Category, "ALL"> => c !== "ALL",
    );
    const items = [
      {
        id: "ALL" as Category,
        label: "ยังไม่อ่านทั้งหมด",
        count: unreadCount,
        sub: `จากทั้งหมด ${all.length} รายการ`,
        dotClass: "bg-primary",
        valueClass: undefined as string | undefined,
      },
      ...roleCats.slice(0, 3).map((cat) => {
        const meta = KPI_META[cat];
        const count = unread.filter((n) => getCategory(n) === cat).length;
        return {
          id: cat as Category,
          label: meta.label,
          count,
          sub: meta.sub,
          dotClass: meta.dotClass,
          valueClass: meta.danger && count > 0 ? "text-destructive" : undefined,
        };
      }),
    ];
    return items;
  }, [role, unread, unreadCount, all.length]);

  const groupedSections = useMemo(() => {
    if (!groupByDate)
      return [{ title: null as string | null, items: pg.slice }];
    const order = ["วันนี้", "เมื่อวาน", "ก่อนหน้านี้"];
    const map = new Map<string, Notif[]>();
    for (const n of pg.slice) {
      const g = getDateGroup(n.createdAt);
      const list = map.get(g) ?? [];
      list.push(n);
      map.set(g, list);
    }
    return order
      .filter((g) => map.has(g))
      .map((g) => ({ title: g, items: map.get(g) ?? [] }));
  }, [pg.slice, groupByDate]);

  const failure = queryFailure([allQueryState]);
  if (failure) return failure;
  return (
    <div className="space-y-5 min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <PageHeader />
            {unreadCount > 0 ? (
              <Badge variant="destructive" className="tabular-nums">
                {unreadCount} ยังไม่อ่าน
              </Badge>
            ) : (
              !isLoading && <Badge variant="success">อ่านครบแล้ว</Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {ROLE_SUBTITLES[role] ?? "ศูนย์รวมงานค้างและแจ้งเตือนตามบทบาทของคุณ"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={search.q}
            onChange={search.setQ}
            placeholder="ค้นหาเอกสาร, สินค้า, สาขา…"
            className="w-full sm:w-56"
          />
          <Button
            variant="outline"
            disabled={unreadCount === 0 || readAll.isPending}
            onClick={async () => {
              const ok = await confirm({
                title: "ทำเครื่องหมายอ่านทั้งหมด?",
                description: "การแจ้งเตือนที่ยังไม่อ่านทั้งหมดจะถูกระบุว่าอ่านแล้ว",
                confirmText: "อ่านทั้งหมด",
              });
              if (ok) readAll.mutate();
            }}
          >
            <CheckCheck className="h-4 w-4" /> อ่านทั้งหมด
          </Button>
        </div>
      </div>

      <div
        className={cn(
          "grid grid-cols-2 gap-3",
          kpis.length >= 4
            ? "lg:grid-cols-4"
            : kpis.length === 3
              ? "lg:grid-cols-3"
              : "lg:grid-cols-2",
        )}
      >
        {kpis.map((k) => {
          const active = category === k.id && k.id !== "ALL";
          const allActive = category === "ALL" && k.id === "ALL";
          return (
            <button
              key={k.id}
              type="button"
              onClick={() =>
                setCategory((prev) =>
                  k.id === "ALL" ? "ALL" : prev === k.id ? "ALL" : k.id,
                )
              }
              className={cn(
                "text-left rounded-xl border bg-card p-3.5 transition-colors hover:border-foreground/25",
                active || allActive
                  ? "border-primary ring-1 ring-primary/30"
                  : "border-border",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground truncate">
                  {k.label}
                </span>
                <span
                  className={cn("h-2 w-2 shrink-0 rounded-full", k.dotClass)}
                />
              </div>
              <div
                className={cn(
                  "text-2xl font-semibold tabular-nums mt-1",
                  k.valueClass,
                )}
              >
                {k.count}
              </div>
              <div className="text-xs text-muted-foreground mt-0.5 truncate">
                {k.sub}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {visibleTabs.map((t) => {
            const active = category === t.id;
            const count =
              t.id === "ALL"
                ? all.length
                : all.filter((n) => getCategory(n) === t.id).length;
            return (
              <Button
                key={t.id}
                size="sm"
                variant={active ? "default" : "outline"}
                onClick={() => setCategory(t.id)}
                className="shrink-0 h-8 gap-1.5"
              >
                {t.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums",
                    active
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {count}
                </span>
              </Button>
            );
          })}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            size="sm"
            variant={onlyUnread ? "default" : "outline"}
            onClick={() => setOnlyUnread((v) => !v)}
            className="h-8"
          >
            ยังไม่อ่าน
          </Button>
          <Button
            size="sm"
            variant={groupByDate ? "secondary" : "outline"}
            onClick={() => setGroupByDate((v) => !v)}
            className="h-8 gap-1.5"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            จัดกลุ่มตามวัน
          </Button>
        </div>
      </div>

      <div className="space-y-4">
        {isLoading && (
          <Card>
            <CardContent className="p-8 text-center text-muted-foreground text-sm">
              กำลังโหลด…
            </CardContent>
          </Card>
        )}

        {!isLoading && base.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center text-muted-foreground">
              <Bell className="h-6 w-6 mx-auto mb-2 opacity-50" />
              ไม่มีการแจ้งเตือนในหมวดนี้
            </CardContent>
          </Card>
        )}

        {!isLoading && base.length > 0 && rows.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center text-muted-foreground">
              <Bell className="h-6 w-6 mx-auto mb-2 opacity-50" />
              ไม่พบการแจ้งเตือนที่ตรงกับคำว่า “{search.q}”
            </CardContent>
          </Card>
        )}

        {!isLoading &&
          rows.length > 0 &&
          groupedSections.map((sec) => (
            <div key={sec.title ?? "all"} className="space-y-2">
              {sec.title && (
                <div className="flex items-center gap-2 px-1">
                  <span className="text-xs font-semibold text-muted-foreground">
                    {sec.title}
                  </span>
                  <span className="h-px flex-1 bg-border" />
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {sec.items.length} รายการ
                  </span>
                </div>
              )}
              <Card className="overflow-hidden">
                <CardContent className="p-0 divide-y">
                  {sec.items.map((n) => {
                    const m = getMeta(n);
                    const Icon = m.icon;
                    const group = getDateGroup(n.createdAt);
                    const canNavigate = m.href && allowedRoutes.has(m.href);
                    return (
                      <div
                        key={n.id}
                        className={cn(
                          "flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3.5 border-l-[3px] transition-colors",
                          n.read
                            ? "border-l-transparent opacity-60"
                            : cn(m.borderClass, "hover:bg-muted/35"),
                        )}
                      >
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <span
                            className={cn(
                              "mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-lg",
                              m.iconClass,
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              {!n.read && (
                                <span
                                  className={cn(
                                    "h-2 w-2 shrink-0 rounded-full",
                                    m.dotClass,
                                  )}
                                />
                              )}
                              <span
                                className={cn(
                                  "text-sm",
                                  n.read ? "font-normal" : "font-semibold",
                                )}
                              >
                                {n.title}
                              </span>
                              <Badge variant={m.badgeVariant}>{m.label}</Badge>
                              {n.channel === "LINE" && (
                                <Badge variant="outline" className="px-1.5">
                                  LINE
                                </Badge>
                              )}
                            </div>
                            {n.body && (
                              <p className="text-sm text-muted-foreground mt-0.5">
                                {n.body}
                              </p>
                            )}
                            <p className="text-xs text-muted-foreground/80 mt-1 flex flex-wrap items-center gap-1.5">
                              <span className="tabular-nums">
                                {formatTime(n.createdAt, group)}
                              </span>
                              <span>·</span>
                              <span>
                                {n.channel === "LINE" ? "LINE" : "ในแอป"}
                              </span>
                              {n.refId && (
                                <>
                                  <span>·</span>
                                  <span className="font-mono">{n.refId}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 sm:shrink-0 pl-12 sm:pl-0">
                          {canNavigate && m.href && m.actionLabel && (
                            <Button
                              size="sm"
                              variant="outline"
                              asChild
                              className="h-8 gap-1"
                            >
                              <Link href={m.href}>
                                {m.actionLabel}
                                <ArrowUpRight className="h-3.5 w-3.5" />
                              </Link>
                            </Button>
                          )}
                          {!n.read && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 gap-1"
                              disabled={readOne.isPending}
                              onClick={() => readOne.mutate(n.id)}
                            >
                              <Check className="h-3.5 w-3.5" />
                              อ่านแล้ว
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </CardContent>
              </Card>
            </div>
          ))}

        {!isLoading && rows.length > 0 && (
          <Card>
            <Pager
              page={pg.page}
              pages={pg.pages}
              total={pg.total}
              onPage={pg.setPage}
            />
          </Card>
        )}
      </div>
    </div>
  );
}
