"use client";
import { PageHeader } from "@/components/PageHeader";
import { useQueryStatus } from "@/components/QueryStatus";
import { useState } from "react";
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
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useQuery } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import {
  DollarSign,
  TrendingUp,
  TrendingDown,
  Percent,
  Receipt,
  Download,
  RotateCcw,
  BadgeDollarSign,
  Gauge,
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
      <CardContent className="p-4">
        <div className="flex items-center justify-between text-muted-foreground">
          <span className="text-[12.5px] font-medium">{label}</span>
          <Icon className="h-4 w-4" />
        </div>
        <div className="mt-2 text-[22px] font-semibold tracking-tight num">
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

export default function ExecutiveFinancePage() {
  const [days, setDays] = useState(30);
  const [franchiseeId, setFranchiseeId] = useState("");
  const [orderType, setOrderType] = useState("");
  const { data: session } = useSession();
  const canExport = ((session?.user as any)?.permissions ?? []).includes(
    "report.export",
  );

  const params = new URLSearchParams({ days: String(days) });
  if (franchiseeId) params.set("franchiseeId", franchiseeId);
  if (orderType) params.set("orderType", orderType);

  const dQuery = useQuery({
    queryKey: ["executive-finance", days, franchiseeId, orderType],
    queryFn: () => api(`/reports/executive?${params.toString()}`),
  });

  const trendQuery = useQuery({
    queryKey: ["executive-finance-trend", days],
    queryFn: () => api<any[]>(`/reports/sales-trend?days=${days}`),
  });

  const fromIso = dQuery.data?.period?.from;
  const toIso = dQuery.data?.period?.to;
  const finQuery = useQuery({
    queryKey: ["executive-finance-rows", fromIso, toIso],
    enabled: Boolean(fromIso && toIso),
    queryFn: () =>
      api<any[]>(
        `/reports/finance?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
      ),
  });

  const { data: d } = dQuery;
  const pnl = d?.pnl ?? {};
  const g = d?.growth ?? {};
  const franchisees: { id: string; name: string }[] =
    d?.filters?.franchisees ?? [];
  const selectedNetworkName = franchisees.find(
    (f) => f.id === franchiseeId,
  )?.name;
  const branches: any[] = (d?.branches ?? []).filter(
    (b: any) => b.type !== "DISTRIBUTION_CENTER",
  );
  const totalRoyalty = branches.reduce(
    (s, b) => s + (b.royaltyEstimate ?? 0),
    0,
  );
  const hasFilter = Boolean(franchiseeId || orderType);

  const trendData = (trendQuery.data ?? []).map((t: any) => ({
    date: t.date.slice(5),
    revenue: +Number(t.revenue ?? 0).toFixed(2),
    orders: t.orders,
  }));

  const allowedBranchIds = new Set(branches.map((b: any) => b.id));
  const finRows = (finQuery.data ?? []).filter((r: any) =>
    franchiseeId ? allowedBranchIds.has(r.id) : true,
  );

  const doExport = async () => {
    try {
      const res = await fetch("/api/v1/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletId: null,
          from: d?.period?.from,
          to: d?.period?.to,
        }),
      });
      if (!res.ok) throw new Error("export ล้มเหลว");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `branchflow-finance-${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("ดาวน์โหลดไฟล์ Excel แล้ว");
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const status = useQueryStatus([dQuery]);
  if (status.blocked) return status.notice;

  const revTone =
    g.pct == null
      ? "text-muted-foreground"
      : g.pct >= 0
        ? "text-success"
        : "text-destructive";

  return (
    <div className="space-y-6">
      {status.notice}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <PageHeader />
            <Badge variant="muted" className="gap-1">
              <BadgeDollarSign className="h-3 w-3" />{" "}
              {selectedNetworkName ?? "ทุกเครือข่าย"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            วิเคราะห์งบกำไรขาดทุน ค่าใช้จ่าย ช่องทางรับชำระ และค่าสิทธิ์ประมาณการ
          </p>
        </div>
        {canExport && (
          <Button variant="outline" onClick={doExport}>
            <Download /> Export Excel
          </Button>
        )}
      </div>

      {/* filter bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            เครือข่าย
          </span>
          <select
            value={franchiseeId}
            onChange={(e) => setFranchiseeId(e.target.value)}
            className="h-8 min-w-[180px] rounded-md border bg-background px-2.5 text-xs"
          >
            <option value="">ทุกเครือข่าย</option>
            {franchisees.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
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
          <div className="flex rounded-md border p-0.5 bg-background">
            {RANGES.map((r) => (
              <button
                key={r.d}
                onClick={() => setDays(r.d)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${days === r.d ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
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
              setFranchiseeId("");
              setOrderType("");
            }}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> ล้างตัวกรอง
          </Button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Tile
          icon={DollarSign}
          label="ยอดขายสุทธิ"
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
          sub={<span>Gross margin {pnl.grossMarginPct ?? 0}%</span>}
        />
        <Tile
          icon={Receipt}
          label="ค่าใช้จ่ายรวม"
          value={bath(pnl.expenseTotal ?? 0)}
          sub={<span>Waste {bath(pnl.wasteValue ?? 0)}</span>}
        />
        <Tile
          icon={Gauge}
          label="กำไรดำเนินงาน"
          value={bath(pnl.operatingProfit ?? 0)}
          tone={
            (pnl.operatingProfit ?? 0) >= 0
              ? "text-success"
              : "text-destructive"
          }
          sub={<span>Oper. margin {pnl.operatingMarginPct ?? 0}%</span>}
        />
        <Tile
          icon={BadgeDollarSign}
          label="ค่าสิทธิ์ประมาณการ"
          value={bath(totalRoyalty)}
          sub={<span>จากยอดขาย {branches.length} สาขา</span>}
        />
      </div>

      {/* Trend + P&L */}
      <div className="grid lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-8">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              แนวโน้มยอดขายรายวัน ({days} วันล่าสุด)
            </CardTitle>
            {hasFilter && (
              <p className="text-xs text-muted-foreground">
                แสดงยอดขายรวมทั้งเครือข่ายตามช่วงเวลา
              </p>
            )}
          </CardHeader>
          <CardContent>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={trendData}
                  margin={{ left: 8, right: 12, top: 8 }}
                >
                  <XAxis
                    dataKey="date"
                    tick={{
                      fontSize: 11,
                      fill: "hsl(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{
                      fontSize: 11,
                      fill: "hsl(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) =>
                      v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`
                    }
                  />
                  <Tooltip
                    formatter={(v: any) => bath(v)}
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 10,
                      fontSize: 13,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="hsl(var(--foreground))"
                    fill="hsl(var(--muted))"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">งบกำไรย่อ (P&amp;L)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {[
              ["ยอดขายรวม", pnl.revenue, ""],
              ["หัก ต้นทุนสินค้า (COGS)", -pnl.cogs, "text-muted-foreground"],
              ["= กำไรขั้นต้น", pnl.grossProfit, "font-semibold"],
              ["หัก ของเสีย (Waste)", -pnl.wasteValue, "text-muted-foreground"],
              [
                "หัก ค่าใช้จ่ายดำเนินงาน",
                -pnl.expenseTotal,
                "text-muted-foreground",
              ],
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
            <div className="border-t pt-2.5 text-xs text-muted-foreground space-y-1">
              <div className="flex justify-between">
                <span>จำนวนบิลรวม</span>
                <span className="num">{fmt(pnl.orders ?? 0)} บิล</span>
              </div>
              <div className="flex justify-between">
                <span>ยอดเฉลี่ยต่อบิล</span>
                <span className="num">
                  {bath(pnl.orders ? pnl.revenue / pnl.orders : 0)}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Payment & Profit breakdown per branch */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">
            สรุปการรับชำระเงินและกำไรแยกตามสาขา
          </CardTitle>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>สาขา</TableHead>
              <TableHead className="text-right">เงินสด</TableHead>
              <TableHead className="text-right">โอน</TableHead>
              <TableHead className="text-right">บัตร</TableHead>
              <TableHead className="text-right">ขายส่ง</TableHead>
              <TableHead className="text-right">ยกเลิก (VOID)</TableHead>
              <TableHead className="text-right">ต้นทุน+ของเสีย+รายจ่าย</TableHead>
              <TableHead className="text-right">กำไรสุทธิ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {finRows.map((r: any) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.name}</TableCell>
                <TableCell className="text-right num">{bath(r.CASH)}</TableCell>
                <TableCell className="text-right num">
                  {bath(r.TRANSFER)}
                </TableCell>
                <TableCell className="text-right num">{bath(r.CARD)}</TableCell>
                <TableCell className="text-right num">
                  {bath(r.wholesale)}
                </TableCell>
                <TableCell className="text-right num text-muted-foreground">
                  {bath(r.voided)}
                </TableCell>
                <TableCell className="text-right num text-muted-foreground">
                  {bath((r.cost ?? 0) + (r.waste ?? 0) + (r.expenses ?? 0))}
                </TableCell>
                <TableCell
                  className={`text-right num font-medium ${(r.profit ?? 0) < 0 ? "text-destructive" : "text-success"}`}
                >
                  {bath(r.profit)}
                </TableCell>
              </TableRow>
            ))}
            {!finRows.length && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-6"
                >
                  ยังไม่มีข้อมูลการเงินในช่วงเวลานี้
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
