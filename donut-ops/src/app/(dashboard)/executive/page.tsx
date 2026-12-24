"use client";
import { PageHeader } from "@/components/PageHeader";
import { useQueryStatus } from "@/components/QueryStatus";
import { useState } from "react";
import Link from "next/link";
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
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Percent,
  Trash2,
  Store,
  Warehouse,
  Download,
  Lightbulb,
  Gauge,
  Globe,
  ArrowRight,
  AlertTriangle,
  Boxes,
  FileClock,
  RotateCcw,
} from "lucide-react";
import { api } from "@/lib/client";
import { bath, fmt } from "@/lib/utils";
import { toast } from "sonner";

const RANGES = [
  { d: 7, t: "7 วัน" },
  { d: 30, t: "30 วัน" },
  { d: 90, t: "90 วัน" },
];

function Tile({ icon: Icon, label, value, sub, tone }: any) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between text-muted-foreground">
          <span className="text-xs font-medium">{label}</span>
          <Icon className="h-4 w-4 text-muted-foreground/60" />
        </div>
        <div className="mt-3 text-[26px] font-semibold leading-tight num">
          {value}
        </div>
        {sub && (
          <div
            className={`mt-2 flex items-center gap-1 text-xs ${tone ?? "text-muted-foreground"}`}
          >
            {sub}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function ExecutiveNetworkPage() {
  const [days, setDays] = useState(30);
  const [region, setRegion] = useState("");
  const [orderType, setOrderType] = useState("");
  const { data: session } = useSession();
  const canExport = ((session?.user as any)?.permissions ?? []).includes(
    "report.export",
  );

  const params = new URLSearchParams({ days: String(days) });
  if (region) params.set("region", region);
  if (orderType) params.set("orderType", orderType);

  const dQuery = useQuery({
    queryKey: ["executive-network", days, region, orderType],
    queryFn: () => api(`/reports/executive?${params.toString()}`),
  });

  const { data: d, isLoading } = dQuery;
  const regions: string[] = d?.filters?.regions ?? [];
  const hasFilter = Boolean(region || orderType);

  const doExport = async () => {
    try {
      const res = await fetch("/api/v1/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletId: null,
          region: region || undefined,
          orderType: orderType || undefined,
          from: d?.period?.from,
          to: d?.period?.to,
        }),
      });
      if (!res.ok) throw new Error("export ล้มเหลว");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `branchflow-network-${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("ดาวน์โหลดไฟล์ Excel แล้ว");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const pnl = d?.pnl ?? {};
  const g = d?.growth ?? {};
  const ch = d?.channels ?? {};
  const storeBranches = (d?.branches ?? []).filter(
    (b: any) => b.type !== "DISTRIBUTION_CENTER",
  );
  const revTone =
    g.pct == null
      ? "text-muted-foreground"
      : g.pct >= 0
        ? "text-success"
        : "text-destructive";
  const catData = (d?.categories ?? []).map((c: any) => ({
    name: c.name,
    revenue: c.revenue,
  }));

  const status = useQueryStatus([dQuery]);
  if (status.blocked) return status.notice;
  return (
    <div className="space-y-6">
      {status.notice}
      <PageHeader
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            <span>ภาพรวมเครือข่าย</span>
            <Badge variant="muted" className="gap-1 font-normal">
              <Globe className="h-3 w-3" />{" "}
              {region ? `เขต${region}` : "ทุกเขต"}
            </Badge>
          </span>
        }
        description={`สรุปผลประกอบการระดับเครือข่าย · ${storeBranches.length} สาขาขาย · อ่านอย่างเดียว`}
        actions={
          canExport ? (
            <Button variant="outline" size="sm" onClick={doExport}>
              <Download /> Export
            </Button>
          ) : undefined
        }
      />

      {/* inline filter bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-card p-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border dark:border-border/50">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            เขต
          </span>
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="h-8 min-w-[160px] rounded-md border bg-background px-2.5 text-xs"
          >
            <option value="">ทุกเขต</option>
            {regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            ช่องทางขาย
          </span>
          <select
            value={orderType}
            onChange={(e) => setOrderType(e.target.value)}
            className="h-8 rounded-md border bg-background px-2.5 text-xs"
          >
            <option value="">ทุกช่องทาง</option>
            <option value="RETAIL">ขายปลีก</option>
            <option value="WHOLESALE">ขายส่ง</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            ช่วงเวลา
          </span>
          <div className="flex max-w-full flex-wrap rounded-xl bg-muted/80 p-1">
            {RANGES.map((r) => (
              <button
                key={r.d}
                onClick={() => setDays(r.d)}
                className={`rounded-lg px-3 py-1 text-xs font-medium transition-all ${days === r.d ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
              >
                {r.t}
              </button>
            ))}
          </div>
        </div>
        {hasFilter && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs ml-auto"
            onClick={() => {
              setRegion("");
              setOrderType("");
            }}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> ล้างตัวกรอง
          </Button>
        )}
      </div>

      {/* scorecard */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,190px),1fr))] gap-4">
        <Tile
          icon={DollarSign}
          label="ยอดขายรวม"
          value={bath(pnl.revenue ?? 0)}
          tone={revTone}
          sub={
            g.pct != null && (
              <>
                {g.pct >= 0 ? (
                  <TrendingUp className="h-3 w-3" />
                ) : (
                  <TrendingDown className="h-3 w-3" />
                )}{" "}
                {g.pct >= 0 ? "+" : ""}
                {g.pct}% เทียบช่วงก่อน
              </>
            )
          }
        />
        <Tile
          icon={Percent}
          label="กำไรขั้นต้น"
          value={bath(pnl.grossProfit ?? 0)}
          sub={<span>margin {pnl.grossMarginPct ?? 0}%</span>}
        />
        <Tile
          icon={Gauge}
          label="กำไรจากการดำเนินงาน"
          value={bath(pnl.operatingProfit ?? 0)}
          tone={
            (pnl.operatingProfit ?? 0) >= 0
              ? "text-success"
              : "text-destructive"
          }
          sub={<span>oper. margin {pnl.operatingMarginPct ?? 0}%</span>}
        />
        <Tile
          icon={Trash2}
          label="Waste rate"
          value={`${pnl.revenue ? ((pnl.wasteValue / pnl.revenue) * 100).toFixed(1) : 0}%`}
          tone={
            (pnl.wasteValue ?? 0) / Math.max(1, pnl.revenue ?? 1) > 0.06
              ? "text-destructive"
              : "text-muted-foreground"
          }
          sub={<span>{bath(pnl.wasteValue ?? 0)}</span>}
        />
        <Tile
          icon={Store}
          label="สาขา · ออเดอร์"
          value={fmt(storeBranches.length)}
          sub={
            <span>
              {fmt(pnl.orders ?? 0)} บิล · เฉลี่ย{" "}
              {bath(pnl.orders ? pnl.revenue / pnl.orders : 0)}/บิล
            </span>
          }
        />
      </div>

      {/* P&L + splits + insights */}
      <div className="grid xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">งบกำไรย่อ (P&amp;L)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {[
              ["ยอดขาย", pnl.revenue, ""],
              ["หัก ต้นทุนสินค้า (COGS)", -pnl.cogs, "text-muted-foreground"],
              ["= กำไรขั้นต้น", pnl.grossProfit, "font-semibold"],
              ["หัก สินค้า (Waste)", -pnl.wasteValue, "text-muted-foreground"],
              ["หัก ค่าใช้จ่าย", -pnl.expenseTotal, "text-muted-foreground"],
            ].map(([l, v, cls]: any) => (
              <div key={l} className="flex justify-between">
                <span className={cls}>{l}</span>
                <span className={`num ${cls}`}>
                  {bath(Math.abs(v ?? 0)).replace(
                    "฿",
                    (v ?? 0) < 0 ? "-฿" : "฿",
                  )}
                </span>
              </div>
            ))}
            <div className="flex justify-between border-t pt-2.5 mt-1 font-semibold">
              <span>กำไรจากการดำเนินงาน</span>
              <span
                className={`num ${(pnl.operatingProfit ?? 0) >= 0 ? "text-success" : "text-destructive"}`}
              >
                {bath(pnl.operatingProfit ?? 0)}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">สัดส่วนช่องทางขาย</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            {[
              ["ขายปลีก", ch.retailShare, "bg-primary"],
              ["ขายส่ง", ch.wholesaleShare, "bg-muted-foreground/35"],
            ].map(([l, v, cls]: any) => (
              <div key={l}>
                <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                  <span className="font-medium text-foreground">{l}</span>
                  <span className="num">
                    {Math.round((v ?? 0) * 100)}% ·{" "}
                    {bath(l === "ขายปลีก" ? ch.retail : ch.wholesale)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full ${cls}`}
                    style={{ width: `${(v ?? 0) * 100}%` }}
                  />
                </div>
              </div>
            ))}
            <div className="pt-1">
              <p className="text-xs text-muted-foreground mb-2">
                รายได้ตามหมวดสินค้า
              </p>
              <div className="h-[120px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={catData}
                    layout="vertical"
                    margin={{ left: 8, right: 12 }}
                  >
                    <XAxis type="number" hide />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={80}
                      tick={{
                        fontSize: 11,
                        fill: "hsl(var(--muted-foreground))",
                      }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: "hsl(var(--muted))" }}
                      formatter={(v: any) => bath(v)}
                      contentStyle={{
                        background: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: 12,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="revenue" radius={[0, 8, 8, 0]} maxBarSize={20}>
                      <Cell fill="hsl(var(--primary))" />
                      <Cell fill="hsl(var(--muted-foreground) / 0.35)" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-3">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Lightbulb className="h-4 w-4" /> ข้อสังเกต &amp; แนะนำ
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {(d?.insights ?? []).map((it: any, i: number) => (
              <div key={i} className="flex gap-2 text-[12.5px] leading-snug">
                <span
                  className={`mt-1.5 h-1.5 w-1.5 flex-none rounded-full ${it.level === "good" ? "bg-success" : it.level === "bad" ? "bg-destructive" : it.level === "warn" ? "bg-warning" : "bg-muted-foreground"}`}
                />
                <span className="text-muted-foreground">{it.text}</span>
              </div>
            ))}
            {isLoading && (
              <p className="text-xs text-muted-foreground">กำลังคำนวณ…</p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* quick drill-down cards */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link href="/executive/warehouse" className="block group">
          <Card className="h-full transition-colors group-hover:bg-muted/40">
            <CardContent className="p-4 flex items-center gap-3">
              <FileClock className="h-4 w-4 shrink-0 text-warning" />
              <div className="flex-1 min-w-0">
                <div className="text-xl font-semibold leading-tight num">
                  {d?.alerts?.expiringCount ?? 0}
                </div>
                <div className="text-xs text-muted-foreground">
                  ล็อตใกล้หมดอายุ
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/executive/warehouse" className="block group">
          <Card className="h-full transition-colors group-hover:bg-muted/40">
            <CardContent className="p-4 flex items-center gap-3">
              <Boxes className="h-4 w-4 shrink-0 text-destructive" />
              <div className="flex-1 min-w-0">
                <div className="text-xl font-semibold leading-tight num">
                  {d?.alerts?.lowStock?.length ?? 0}
                </div>
                <div className="text-xs text-muted-foreground">
                  ต่ำกว่าจุดสั่งซื้อ
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/executive/warehouse" className="block group">
          <Card className="h-full transition-colors group-hover:bg-muted/40">
            <CardContent className="p-4 flex items-center gap-3">
              <AlertTriangle className="h-4 w-4 shrink-0 text-muted-foreground" />
              <div className="flex-1 min-w-0">
                <div className="text-xl font-semibold leading-tight num">
                  {(d?.alerts?.pendingPO ?? 0) + (d?.alerts?.pendingDO ?? 0)}
                </div>
                <div className="text-xs text-muted-foreground">
                  PO/DO รอดำเนินการ
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
            </CardContent>
          </Card>
        </Link>
        <Link href="/executive/stores" className="block group">
          <Card className="h-full bg-primary/[0.06] transition-colors group-hover:bg-primary/[0.1]">
            <CardContent className="p-4 flex items-center gap-3">
              <Warehouse className="h-4 w-4 shrink-0 text-primary" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold leading-snug text-primary">
                  เจาะลึกสาขา &amp; คลัง
                </div>
                <div className="text-xs text-muted-foreground">
                  ดูจัดอันดับสาขาทั้งหมด
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-primary" />
            </CardContent>
          </Card>
        </Link>
      </div>

      {/* product margin */}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <div className="border-b border-border/50 px-5 py-3.5 text-sm font-medium">
            กำไรสูงสุด (ตามสินค้า)
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>สินค้า</TableHead>
                <TableHead className="text-right">จำนวน</TableHead>
                <TableHead className="text-right">ยอดขาย</TableHead>
                <TableHead className="text-right">Margin%</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(d?.topProducts ?? []).map((p: any) => (
                <TableRow key={p.name}>
                  <TableCell>{p.name}</TableCell>
                  <TableCell className="text-right num">{fmt(p.qty)}</TableCell>
                  <TableCell className="text-right num">
                    {bath(p.revenue)}
                  </TableCell>
                  <TableCell className="text-right num text-success">
                    {p.marginPct}%
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
        <Card>
          <div className="border-b border-border/50 px-5 py-3.5 text-sm font-medium">
            Margin ต่ำ (ควรทบทวน)
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>สินค้า</TableHead>
                <TableHead className="text-right">จำนวน</TableHead>
                <TableHead className="text-right">ยอดขาย</TableHead>
                <TableHead className="text-right">Margin%</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(d?.lowMarginProducts ?? []).map((p: any) => (
                <TableRow key={p.name}>
                  <TableCell>{p.name}</TableCell>
                  <TableCell className="text-right num">{fmt(p.qty)}</TableCell>
                  <TableCell className="text-right num">
                    {bath(p.revenue)}
                  </TableCell>
                  <TableCell className="text-right num text-destructive">
                    {p.marginPct}%
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
