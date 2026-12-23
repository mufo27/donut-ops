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
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useQuery } from "@tanstack/react-query";
import { usePagination, Pager } from "@/components/Pager";
import {
  Store,
  TrendingUp,
  TrendingDown,
  DollarSign,
  Percent,
  Trash2,
  ArrowLeft,
  ChevronRight,
  Gauge,
  RotateCcw,
} from "lucide-react";
import { api } from "@/lib/client";
import { bath, fmt } from "@/lib/utils";

const flagMap: Record<string, { v: any; t: string }> = {
  ok: { v: "muted", t: "ปกติ" },
  waste_high: { v: "destructive", t: "Waste สูง" },
  declining: { v: "warning", t: "ยอดลด" },
  growing: { v: "success", t: "เติบโต" },
};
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

export default function ExecutiveStoresPage() {
  const [days, setDays] = useState(30);
  const [franchiseeId, setFranchiseeId] = useState("");
  const [storeId, setStoreId] = useState("");
  const [orderType, setOrderType] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const params = new URLSearchParams({ days: String(days) });
  if (storeId) params.set("outletId", storeId);
  if (franchiseeId) params.set("franchiseeId", franchiseeId);
  if (orderType) params.set("orderType", orderType);

  const dQuery = useQuery({
    queryKey: ["executive-stores", storeId, franchiseeId, orderType, days],
    queryFn: () => api(`/reports/executive?${params.toString()}`),
  });

  const { data: d } = dQuery;
  const pnl = d?.pnl ?? {};
  const g = d?.growth ?? {};
  const franchisees: { id: string; name: string }[] =
    d?.filters?.franchisees ?? [];
  const allStores: {
    id: string;
    name: string;
    franchiseeId: string | null;
  }[] = d?.filters?.stores ?? [];
  const storeOptions = franchiseeId
    ? allStores.filter((s) => s.franchiseeId === franchiseeId)
    : allStores;
  const selectedStoreName = allStores.find((s) => s.id === storeId)?.name;

  const rawBranches = (d?.branches ?? []).filter(
    (b: any) => b.type !== "DISTRIBUTION_CENTER",
  );
  const branches = statusFilter
    ? rawBranches.filter((b: any) => b.flag === statusFilter)
    : rawBranches;
  const pgBranch = usePagination(branches, 10);

  const hasFilter = Boolean(
    franchiseeId || storeId || orderType || statusFilter,
  );

  const status = useQueryStatus([dQuery]);
  if (status.blocked) return status.notice;

  const revTone =
    g.pct == null
      ? "text-muted-foreground"
      : g.pct >= 0
        ? "text-success"
        : "text-destructive";

  const chartData = branches.slice(0, 8).map((b: any) => ({
    name: b.name.length > 14 ? `${b.name.slice(0, 14)}…` : b.name,
    revenue: b.revenue,
  }));

  const growingCount = rawBranches.filter(
    (b: any) => b.flag === "growing",
  ).length;
  const alertCount = rawBranches.filter(
    (b: any) => b.flag === "waste_high" || b.flag === "declining",
  ).length;
  const topBranch = rawBranches[0];

  return (
    <div className="space-y-6">
      {status.notice}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <PageHeader />
            <Badge variant="muted" className="gap-1">
              <Store className="h-3 w-3" /> {selectedStoreName ?? "ทุกสาขา"}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {storeId
              ? "เจาะลึกผลประกอบการรายสาขา · อ่านอย่างเดียว"
              : `เปรียบเทียบและจัดอันดับ ${branches.length} สาขา · คลิกสาขาเพื่อเจาะลึก`}
          </p>
        </div>
        {storeId && (
          <Button variant="outline" size="sm" onClick={() => setStoreId("")}>
            <ArrowLeft className="h-4 w-4 mr-1" /> ดูรวมทุกสาขา
          </Button>
        )}
      </div>

      {/* inline filter bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            เครือข่าย
          </span>
          <select
            value={franchiseeId}
            onChange={(e) => {
              const next = e.target.value;
              setFranchiseeId(next);
              if (
                next &&
                storeId &&
                allStores.find((s) => s.id === storeId)?.franchiseeId !== next
              ) {
                setStoreId("");
              }
            }}
            className="h-8 min-w-[160px] rounded-md border bg-background px-2.5 text-xs"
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
            สาขา
          </span>
          <select
            value={storeId}
            onChange={(e) => setStoreId(e.target.value)}
            className="h-8 min-w-[180px] rounded-md border bg-background px-2.5 text-xs"
          >
            <option value="">ทุกสาขา</option>
            {storeOptions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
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
        {!storeId && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
              สถานะ
            </span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-md border bg-background px-2.5 text-xs"
            >
              <option value="">ทุกสถานะ</option>
              <option value="growing">เติบโต</option>
              <option value="ok">ปกติ</option>
              <option value="declining">ยอดลด</option>
              <option value="waste_high">Waste สูง</option>
            </select>
          </div>
        )}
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
              setStoreId("");
              setOrderType("");
              setStatusFilter("");
            }}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> ล้างตัวกรอง
          </Button>
        )}
      </div>

      {/* Mode 1: All Stores Comparison */}
      {!storeId ? (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Tile
              icon={Store}
              label="จำนวนสาขาขาย"
              value={fmt(rawBranches.length)}
              sub={<span>เติบโต {growingCount} สาขา</span>}
            />
            <Tile
              icon={DollarSign}
              label="ยอดขายอันดับ 1"
              value={topBranch ? bath(topBranch.revenue) : "฿0"}
              sub={<span>{topBranch?.name ?? "-"}</span>}
            />
            <Tile
              icon={Trash2}
              label="สาขาต้องติดตาม"
              value={fmt(alertCount)}
              tone={alertCount > 0 ? "text-warning" : "text-muted-foreground"}
              sub={<span>Waste สูง หรือยอดขายลดลง</span>}
            />
            <Tile
              icon={Percent}
              label="กำไรขั้นต้นเฉลี่ย"
              value={`${pnl.grossMarginPct ?? 0}%`}
              sub={<span>ช่วง {days} วันล่าสุด</span>}
            />
          </div>

          {chartData.length > 0 && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">
                  เปรียบเทียบยอดขายตามสาขา
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={chartData}
                      margin={{ left: 8, right: 12, bottom: 8 }}
                    >
                      <XAxis
                        dataKey="name"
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
                        cursor={{ fill: "hsl(var(--muted))" }}
                        formatter={(v: any) => bath(v)}
                        contentStyle={{
                          background: "hsl(var(--card))",
                          border: "1px solid hsl(var(--border))",
                          borderRadius: 10,
                          fontSize: 13,
                        }}
                      />
                      <Bar
                        dataKey="revenue"
                        fill="hsl(var(--foreground))"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={42}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">จัดอันดับสาขา</CardTitle>
              <p className="text-xs text-muted-foreground">
                คลิกที่แถวสาขาเพื่อเจาะลึกยอดขาย กำไร และของเสียของสาขานั้น ·
                ค่าสิทธิ์ประเมินจากยอดขายสุทธิคูณอัตราปัจจุบัน
              </p>
            </CardHeader>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>สาขา</TableHead>
                  <TableHead>เครือข่าย</TableHead>
                  <TableHead className="text-right">ยอดขาย</TableHead>
                  <TableHead className="text-right">กำไรดำเนินงาน</TableHead>
                  <TableHead className="text-right">ค่าสิทธิ์ประมาณการ</TableHead>
                  <TableHead className="text-right">Margin%</TableHead>
                  <TableHead className="text-right">Waste%</TableHead>
                  <TableHead className="text-right">โตเทียบช่วง</TableHead>
                  <TableHead>สถานะ</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {pgBranch.slice.map((b: any) => (
                  <TableRow
                    key={b.id}
                    className="cursor-pointer hover:bg-muted/50"
                    onClick={() => setStoreId(b.id)}
                  >
                    <TableCell>
                      <div className="font-medium">{b.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {b.type}
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {b.franchisee}
                    </TableCell>
                    <TableCell className="text-right num">
                      {bath(b.revenue)}
                    </TableCell>
                    <TableCell
                      className={
                        b.operatingProfit < 0
                          ? "text-right num text-destructive"
                          : "text-right num"
                      }
                    >
                      {bath(b.operatingProfit)}
                    </TableCell>
                    <TableCell className="text-right num">
                      {bath(b.royaltyEstimate)}
                    </TableCell>
                    <TableCell className="text-right num">
                      {b.marginPct}%
                    </TableCell>
                    <TableCell
                      className={`text-right num ${b.wastePct > 7 ? "text-destructive font-semibold" : ""}`}
                    >
                      {b.wastePct}%
                    </TableCell>
                    <TableCell
                      className={`text-right num ${b.growthPct == null ? "text-muted-foreground" : b.growthPct >= 0 ? "text-success" : "text-destructive"}`}
                    >
                      {b.growthPct == null
                        ? "—"
                        : `${b.growthPct >= 0 ? "+" : ""}${b.growthPct}%`}
                    </TableCell>
                    <TableCell>
                      <Badge variant={flagMap[b.flag]?.v}>
                        {flagMap[b.flag]?.t}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <ChevronRight className="h-4 w-4 text-muted-foreground inline" />
                    </TableCell>
                  </TableRow>
                ))}
                {!pgBranch.slice.length && (
                  <TableRow>
                    <TableCell
                      colSpan={10}
                      className="text-center text-muted-foreground py-6"
                    >
                      ไม่พบสาขาที่ตรงกับตัวกรอง
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Pager
              page={pgBranch.page}
              pages={pgBranch.pages}
              total={pgBranch.total}
              onPage={pgBranch.setPage}
              unit="สาขา"
            />
          </Card>
        </>
      ) : (
        /* Mode 2: Single Store Drill-down */
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Tile
              icon={DollarSign}
              label="ยอดขายสาขา"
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
          </div>

          <div className="grid lg:grid-cols-2 gap-4">
            <Card>
              <div className="border-b px-5 py-3.5 font-semibold text-sm">
                สินค้าขายดี/กำไรสูงของสาขานี้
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
                      <TableCell className="text-right num">
                        {fmt(p.qty)}
                      </TableCell>
                      <TableCell className="text-right num">
                        {bath(p.revenue)}
                      </TableCell>
                      <TableCell className="text-right num text-success">
                        {p.marginPct}%
                      </TableCell>
                    </TableRow>
                  ))}
                  {!(d?.topProducts ?? []).length && (
                    <TableRow>
                      <TableCell
                        colSpan={4}
                        className="text-center text-muted-foreground py-6"
                      >
                        ยังไม่มีข้อมูลการขายในช่วงเวลานี้
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">มูลค่าของเสียแยกตามสาเหตุ</CardTitle>
              </CardHeader>
              <CardContent>
                {(d?.wasteReasons ?? []).length > 0 ? (
                  d.wasteReasons.map((w: { reason: string; cost: number }) => (
                    <div
                      key={w.reason}
                      className="flex justify-between border-b py-2 text-sm last:border-b-0"
                    >
                      <span>{w.reason}</span>
                      <strong className="num">{bath(w.cost)}</strong>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground py-4 text-center">
                    ไม่พบบันทึกของเสียในช่วงเวลานี้
                  </p>
                )}
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
