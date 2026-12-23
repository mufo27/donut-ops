"use client";
import { useQueryStatus } from "@/components/QueryStatus";
import { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  ShoppingCart,
  Trash2,
  DollarSign,
  Boxes,
  Truck,
  Warehouse,
  Receipt,
  Store,
  ClipboardCheck,
  AlertTriangle,
  CheckCircle2,
  Download,
} from "lucide-react";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { hasPerm } from "@/lib/rbac";
import { bath, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { AdminConsole } from "@/components/AdminConsole";

function Stat({ icon: Icon, label, value, sub, tone }: any) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between text-muted-foreground">
          <span className="text-[13px] font-medium">{label}</span>
          <Icon className="h-4 w-4" />
        </div>
        <div className="mt-3 text-2xl font-semibold tracking-tight num">
          {value}
        </div>
        {sub && (
          <div
            className={`mt-1 flex items-center gap-1 text-xs ${tone ?? "text-muted-foreground"}`}
          >
            {sub}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
const flagMap: Record<string, { v: any; t: string }> = {
  ok: { v: "muted", t: "ปกติ" },
  waste_high: { v: "destructive", t: "Waste สูง" },
  stockout_risk: { v: "warning", t: "สั่งไม่พอ" },
};

function BranchTable({
  rows,
  cols = "sales",
}: {
  rows: any[];
  cols?: "sales" | "profit";
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">เครือข่ายสาขา</CardTitle>
      </CardHeader>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>สาขา</TableHead>
            <TableHead>ประเภท</TableHead>
            <TableHead className="text-right">ยอดขาย</TableHead>
            {cols === "profit" ? (
              <TableHead className="text-right">กำไรขั้นต้น</TableHead>
            ) : (
              <TableHead className="text-right">Waste%</TableHead>
            )}
            <TableHead className="text-right">สต๊อกเสี่ยง</TableHead>
            <TableHead>สถานะ</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((o) => (
            <TableRow key={o.id}>
              <TableCell>
                <div className="font-medium">{o.name}</div>
                <div className="text-xs text-muted-foreground">
                  {o.franchisee}
                </div>
              </TableCell>
              <TableCell>
                <Badge variant="muted">{o.type}</Badge>
              </TableCell>
              <TableCell className="text-right num">
                {bath(o.revenue)}
              </TableCell>
              {cols === "profit" ? (
                <TableCell className="text-right num">
                  {bath(o.grossProfit)}
                </TableCell>
              ) : (
                <TableCell
                  className={`text-right num ${o.wastePct > 7 ? "text-destructive font-semibold" : ""}`}
                >
                  {o.wastePct}%
                </TableCell>
              )}
              <TableCell className="text-right num">{o.stockoutRisk}</TableCell>
              <TableCell>
                <Badge variant={flagMap[o.flag]?.v}>{flagMap[o.flag]?.t}</Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

function TaskList({
  title,
  icon: Icon,
  items,
  empty,
}: {
  title: string;
  icon: any;
  items: { code: string; sub: string; right: string }[];
  empty: string;
}) {
  const I = Icon;
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <I className="h-4 w-4" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {items.length === 0 && (
          <p className="text-sm text-muted-foreground py-2 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-success" /> {empty}
          </p>
        )}
        {items.map((t, i) => (
          <div
            key={i}
            className="flex items-center justify-between border-b last:border-0 py-1.5 text-sm"
          >
            <div>
              <div className="font-medium">{t.code}</div>
              <div className="text-xs text-muted-foreground">{t.sub}</div>
            </div>
            <span className="num text-muted-foreground">{t.right}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function RoleDashboard({ role }: { role: string }) {
  const outlet = useOutlet();
  const router = useRouter();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canReport = hasPerm(perms, "report.read");
  const canDispatch = hasPerm(perms, "dispatch.read");
  const canStock = hasPerm(perms, "stock.read");
  const canPurchase = hasPerm(perms, "purchase.read");
  const canExport = hasPerm(perms, "report.export");
  const canSR = hasPerm(perms, "stockrequest.read");
  const canForecast = hasPerm(perms, "forecast.read");

  const exportReport = async () => {
    try {
      const res = await fetch("/api/v1/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outletId: outlet ?? undefined }),
      });
      if (!res.ok) throw new Error("ส่งออกรายงานไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `branchflow-report-${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("ดาวน์โหลดไฟล์ Excel เรียบร้อยแล้ว", {
        description: "เปิดไฟล์ได้จากโฟลเดอร์ดาวน์โหลดของคุณ",
      });
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const sumQuery = useQuery({
    queryKey: ["summary", outlet],
    queryFn: () =>
      api(`/reports/summary${outlet ? `?outletId=${outlet}` : ""}`),
    enabled: canReport,
  });
  const netQuery = useQuery({
    queryKey: ["network", outlet],
    queryFn: () =>
      api(`/reports/network${outlet ? `?outletId=${outlet}` : ""}`),
    enabled: canReport,
  });
  const dispatchQuery = useQuery({
    queryKey: ["dispatch", outlet],
    queryFn: () => api(`/dispatch${outlet ? `?outletId=${outlet}` : ""}`),
    enabled: canDispatch,
  });
  const expiringQuery = useQuery({
    queryKey: ["expiring", outlet],
    queryFn: () => api(`/stock/expiring${outlet ? `?outletId=${outlet}` : ""}`),
    enabled: canStock,
  });
  const poQuery = useQuery({
    queryKey: ["po", outlet],
    queryFn: () =>
      api(`/purchase-orders${outlet ? `?outletId=${outlet}` : ""}`),
    enabled: canPurchase,
  });
  const unreadQuery = useQuery({
    queryKey: ["unread-count"],
    queryFn: () => api<{ count: number }>("/notifications/unread-count"),
    refetchInterval: 20000,
  });
  const srListQuery = useQuery({
    queryKey: ["stock-requests", outlet],
    queryFn: () => api(`/stock-requests${outlet ? `?outletId=${outlet}` : ""}`),
    enabled: canSR,
  });
  const forecastQuery = useQuery({
    queryKey: ["forecast-purchase", outlet],
    queryFn: () => api(`/forecast/purchase${outlet ? `?dcId=${outlet}` : ""}`),
    enabled: canForecast && role === "DC_STAFF",
  });

  const { data: sum } = sumQuery;
  const { data: net } = netQuery;
  const { data: dispatch } = dispatchQuery;
  const { data: expiring } = expiringQuery;
  const { data: po } = poQuery;
  const { data: unread } = unreadQuery;
  const { data: srList } = srListQuery;
  const { data: forecast } = forecastQuery;
  const dList = (dispatch ?? []) as any[];
  const toReceive = dList.filter((x) => x.status === "DISPATCHED");
  const doDraft = dList.filter((x) => x.status === "DRAFT");
  const poList = (po ?? []) as any[];
  const poDraft = poList.filter((x) => x.status === "DRAFT");
  const poApproved = poList.filter((x) => x.status === "APPROVED");
  const exp = (expiring ?? []) as any[];
  const branches = (net?.outlets ?? []) as any[];
  const srs = (srList ?? []) as any[];
  const srPending = srs.filter((x) => x.status === "PENDING");
  const fc = (forecast ?? []) as any[];
  const srStatus: Record<string, string> = {
    PENDING: "รอศูนย์อนุมัติ",
    CONVERTED: "อนุมัติเป็นใบส่งแล้ว",
    REJECTED: "ถูกปฏิเสธ",
    CANCELLED: "ยกเลิก",
  };

  const title: Record<string, string> = {
    CASHIER: "ร้านของฉัน · กะนี้",
    STORE_MANAGER: "ร้านของฉัน",
    DC_STAFF: "ศูนย์กระจายสินค้า · วันนี้",
    NETWORK_MANAGER: "ภาพรวมโซนของฉัน",
    ACCOUNTANT: "ภาพรวมการเงิน",
  };

  const status = useQueryStatus([
    ...(canReport ? [sumQuery] : []),
    ...(canReport ? [netQuery] : []),
    ...(canDispatch ? [dispatchQuery] : []),
    ...(canStock ? [expiringQuery] : []),
    ...(canPurchase ? [poQuery] : []),
    unreadQuery,
    ...(canSR ? [srListQuery] : []),
    ...(canForecast && role === "DC_STAFF" ? [forecastQuery] : []),
  ]);
  if (status.blocked) return status.notice;
  return (
    <div className="space-y-6">
      {status.notice}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Store className="h-5 w-5" /> {title[role] ?? "แดชบอร์ด"}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {role.replace("_", " ")} ·{" "}
            {outlet
              ? `กำลังดู: ${branches[0]?.name ?? "สาขาที่เลือก"}`
              : branches.length
                ? `${branches.length} สาขา (ทั้งเครือข่าย)`
                : "สาขาของคุณ"}{" "}
            · อัปเดตเรียลไทม์
          </p>
        </div>
        {role === "CASHIER" && (
          <Button onClick={() => router.push("/pos")}>
            <ShoppingCart /> เปิดหน้าจอขาย (POS)
          </Button>
        )}
        {role === "DC_STAFF" && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => router.push("/receiving")}>
              <Warehouse /> รับเข้าสินค้า
            </Button>
            <Button onClick={() => router.push("/dispatch")}>
              สร้างใบส่งสินค้า
            </Button>
          </div>
        )}
        {role === "ACCOUNTANT" && canExport && (
          <Button variant="outline" onClick={exportReport}>
            <Download /> ส่งออกรายงาน (Excel)
          </Button>
        )}
      </div>

      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {canReport ? (
          <>
            <Stat
              icon={DollarSign}
              label="ยอดขายวันนี้"
              value={bath(sum?.revenue ?? 0)}
              sub={
                hasPerm(perms, "finance.read") && (
                  <span>กำไร {bath(sum?.grossProfit ?? 0)}</span>
                )
              }
              tone="text-success"
            />
            <Stat
              icon={ShoppingCart}
              label="ออเดอร์"
              value={fmt(sum?.orders ?? 0)}
              sub={
                <span>
                  เฉลี่ย{" "}
                  {bath((sum?.revenue ?? 0) / Math.max(1, sum?.orders ?? 1))}/บิล
                </span>
              }
            />
            {hasPerm(perms, "finance.read") && (
              <>
                {" "}
                <Stat
                  icon={Trash2}
                  label="ของเสีย"
                  value={`${sum?.wastePct ?? 0}%`}
                  sub={<span>{bath(sum?.wasteValue ?? 0)}</span>}
                  tone={
                    sum?.wastePct > 6
                      ? "text-destructive"
                      : "text-muted-foreground"
                  }
                />
                <Stat
                  icon={Boxes}
                  label="มูลค่าสต๊อก"
                  value={bath(sum?.inventoryValue ?? 0)}
                  sub={<span>ใกล้หมดอายุ {sum?.expiring?.length ?? 0}</span>}
                />
              </>
            )}
          </>
        ) : (
          <>
            <Stat
              icon={Truck}
              label="รอตรวจรับ "
              value={fmt(toReceive.length)}
              sub={<span>จากศูนย์กระจายสินค้า</span>}
              tone={toReceive.length ? "text-warning" : "text-muted-foreground"}
            />
            <Stat
              icon={Boxes}
              label="สินค้าใกล้หมดอายุ"
              value={fmt(exp.length)}
              sub={<span>ภายใน 5 วัน</span>}
              tone={exp.length ? "text-warning" : "text-muted-foreground"}
            />
            <Stat
              icon={ClipboardCheck}
              label="แจ้งเตือน"
              value={fmt(unread?.count ?? 0)}
              sub={<span>ยังไม่อ่าน</span>}
            />
            <Stat
              icon={Store}
              label="สาขาของฉัน"
              value={fmt(branches.length || 1)}
              sub={<span>{branches[0]?.name ?? ""}</span>}
            />
          </>
        )}
      </div>

      {/* branches (roles that see network) */}
      {hasPerm(perms, "finance.read") && branches.length > 1 && (
        <BranchTable
          rows={branches}
          cols={role === "ACCOUNTANT" ? "profit" : "sales"}
        />
      )}

      {/* role-specific tasks */}
      <div className="grid lg:grid-cols-2 gap-4">
        {role === "CASHIER" && (
          <TaskList
            title="รอตรวจรับของ "
            icon={Truck}
            empty="ไม่มีรายการรอรับ"
            items={toReceive.map((x) => ({
              code: x.code,
              sub: `จาก ${x.fromHub}`,
              right: `${fmt(x.qty)} ชิ้น`,
            }))}
          />
        )}
        {role === "STORE_MANAGER" && (
          <TaskList
            title="รอตรวจรับของ "
            icon={Truck}
            empty="ไม่มีรายการรอรับ"
            items={toReceive.map((x) => ({
              code: x.code,
              sub: `จาก ${x.fromHub}`,
              right: `${fmt(x.qty)} ชิ้น`,
            }))}
          />
        )}
        {role === "STORE_MANAGER" && (
          <TaskList
            title="สินค้าใกล้หมดอายุ"
            icon={AlertTriangle}
            empty="ไม่มีของใกล้หมด"
            items={exp.map((x) => ({
              code: x.name,
              sub: `${x.outlet} · เหลือ ${x.daysLeft} วัน`,
              right: `${fmt(x.qty, 1)} ${x.unit}`,
            }))}
          />
        )}
        {role === "STORE_MANAGER" && canSR && (
          <TaskList
            title="ใบสั่งสินค้าของฉัน"
            icon={ClipboardCheck}
            empty="ยังไม่มีใบสั่งสินค้า — กดเมนู “สั่งสินค้า” เพื่อสั่งจากศูนย์กระจายสินค้า"
            items={srs.slice(0, 5).map((x) => ({
              code: x.code,
              sub: srStatus[x.status] ?? x.status,
              right: `${fmt(x.qty)} ชิ้น`,
            }))}
          />
        )}
        {role === "DC_STAFF" && canSR && (
          <TaskList
            title="ใบสั่งสินค้ารออนุมัติ"
            icon={ClipboardCheck}
            empty="ไม่มีใบสั่งสินค้าค้าง"
            items={srPending.map((x) => ({
              code: x.code,
              sub: `จาก ${x.outlet}`,
              right: `${fmt(x.qty)} ชิ้น`,
            }))}
          />
        )}
        {role === "DC_STAFF" && canForecast && (
          <TaskList
            title="แนะนำสั่งซื้อ (จากยอดขาย 7 วัน + lead time)"
            icon={Warehouse}
            empty="ยังไม่มีข้อมูลพอพยากรณ์"
            items={fc.slice(0, 5).map((x) => ({
              code: x.name,
              sub: `เฉลี่ยขาย ${fmt(x.avgDailySold, 1)}/วัน · ${x.supplierName ?? "ไม่ระบุราย"}`,
              right: `สั่ง ${fmt(x.suggestQty)} ชิ้น`,
            }))}
          />
        )}
        {role === "DC_STAFF" && (
          <TaskList
            title="ต้องส่ง (DO ร่าง)"
            icon={Truck}
            empty="ไม่มี DO ค้างส่ง"
            items={doDraft.map((x) => ({
              code: x.code,
              sub: `ไป ${x.toOutlet}`,
              right: `${fmt(x.qty)} ชิ้น`,
            }))}
          />
        )}
        {role === "DC_STAFF" && (
          <TaskList
            title="ใกล้หมดอายุ / PO ร่าง"
            icon={Warehouse}
            empty="สต๊อกปกติ"
            items={[
              ...exp.slice(0, 4).map((x) => ({
                code: x.name,
                sub: `ใกล้หมด · เหลือ ${x.daysLeft} วัน`,
                right: `${fmt(x.qty, 1)} ${x.unit}`,
              })),
              ...poDraft.map((x) => ({
                code: x.code,
                sub: `PO ร่าง · ${x.supplier}`,
                right: bath(x.totalCost),
              })),
            ]}
          />
        )}
        {role === "NETWORK_MANAGER" && (
          <TaskList
            title="งานที่ต้องอนุมัติ"
            icon={Receipt}
            empty="ไม่มีงานค้าง"
            items={[
              ...poDraft.map((x) => ({
                code: x.code,
                sub: `PO ร่าง · ${x.supplier}`,
                right: bath(x.totalCost),
              })),
              ...poApproved.map((x) => ({
                code: x.code,
                sub: `PO อนุมัติรอรับ · ${x.supplier}`,
                right: bath(x.totalCost),
              })),
              ...toReceive.map((x) => ({
                code: x.code,
                sub: `DO ส่งแล้วรอรับ · ${x.toOutlet}`,
                right: `${fmt(x.qty)} ชิ้น`,
              })),
            ]}
          />
        )}
        {role === "NETWORK_MANAGER" && (
          <TaskList
            title="สินค้าใกล้หมดอายุ (โซน)"
            icon={AlertTriangle}
            empty="ไม่มีของใกล้หมด"
            items={exp.map((x) => ({
              code: x.name,
              sub: `${x.outlet} · เหลือ ${x.daysLeft} วัน`,
              right: `${fmt(x.qty, 1)} ${x.unit}`,
            }))}
          />
        )}
        {role === "ACCOUNTANT" && branches.length <= 1 && (
          <TaskList
            title="ยอดซื้อตามซัพพลายเออร์"
            icon={Receipt}
            empty="ยังไม่มี PO"
            items={poList.slice(0, 6).map((x) => ({
              code: x.supplier ?? "-",
              sub: `${x.code} · ${x.status}`,
              right: bath(x.totalCost),
            }))}
          />
        )}
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const role = (session?.user as any)?.roleName as string;
  useEffect(() => {
    if (role === "EXECUTIVE") router.replace("/executive");
  }, [role, router]);
  if (!session) return null;
  if (hasPerm(perms, "admin.view")) return <AdminConsole />;
  if (role === "EXECUTIVE") return null;
  return <RoleDashboard role={role} />;
}
