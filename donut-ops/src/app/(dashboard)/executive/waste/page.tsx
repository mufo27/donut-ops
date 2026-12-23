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
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useQuery } from "@tanstack/react-query";
import { usePagination, Pager } from "@/components/Pager";
import {
  Trash2,
  FileClock,
  AlertTriangle,
  Percent,
  RotateCcw,
} from "lucide-react";
import { api } from "@/lib/client";
import { bath, fmt } from "@/lib/utils";

const RANGES = [
  { d: 7, t: "7 วัน" },
  { d: 30, t: "30 วัน" },
  { d: 90, t: "90 วัน" },
];
const EXP_DAYS = [
  { d: 3, t: "3 วัน" },
  { d: 5, t: "5 วัน" },
  { d: 7, t: "7 วัน" },
  { d: 14, t: "14 วัน" },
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

export default function ExecutiveWastePage() {
  const [days, setDays] = useState(30);
  const [expDays, setExpDays] = useState(5);
  const [franchiseeId, setFranchiseeId] = useState("");
  const [storeId, setStoreId] = useState("");

  const params = new URLSearchParams({ days: String(days) });
  if (franchiseeId) params.set("franchiseeId", franchiseeId);
  if (storeId) params.set("outletId", storeId);

  const dQuery = useQuery({
    queryKey: ["executive-waste", days, franchiseeId, storeId],
    queryFn: () => api(`/reports/executive?${params.toString()}`),
  });

  const expParams = new URLSearchParams({ days: String(expDays) });
  if (storeId) expParams.set("outletId", storeId);
  const expQuery = useQuery({
    queryKey: ["executive-expiring", expDays, storeId],
    queryFn: () => api(`/reports/expiring?${expParams.toString()}`),
  });

  const { data: d } = dQuery;
  const pnl = d?.pnl ?? {};
  const exp = expQuery.data ?? {};
  const franchisees: { id: string; name: string }[] =
    d?.filters?.franchisees ?? [];
  const allStores: {
    id: string;
    name: string;
    franchiseeId: string | null;
  }[] = d?.filters?.stores ?? [];
  const storeOptions = franchiseeId
    ? allStores.filter((st) => st.franchiseeId === franchiseeId)
    : allStores;

  const branches = (d?.branches ?? [])
    .filter((b: any) => b.type !== "DISTRIBUTION_CENTER")
    .sort((a: any, b: any) => b.wastePct - a.wastePct);

  const wastePct = pnl.revenue
    ? ((pnl.wasteValue / pnl.revenue) * 100).toFixed(1)
    : "0.0";

  const chartData = branches.slice(0, 8).map((b: any) => ({
    name: b.name.length > 14 ? `${b.name.slice(0, 14)}…` : b.name,
    wastePct: b.wastePct,
  }));

  const pgLots = usePagination(exp.lots ?? [], 10);
  const hasFilter = Boolean(franchiseeId || storeId);

  const status = useQueryStatus([dQuery, expQuery]);
  if (status.blocked) return status.notice;

  return (
    <div className="space-y-6">
      {status.notice}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <PageHeader />
            <Badge variant="muted" className="gap-1">
              <Trash2 className="h-3 w-3" /> ความสูญเสีย &amp; FEFO
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            ติดตามอัตราของเสียเทียบสาขา สาเหตุ และล็อตที่กำลังจะหมดอายุทั้งระบบ
          </p>
        </div>
      </div>

      {/* filter bar */}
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
                allStores.find((st) => st.id === storeId)?.franchiseeId !== next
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
            className="h-8 min-w-[160px] rounded-md border bg-background px-2.5 text-xs"
          >
            <option value="">ทุกสาขา (รวมคลัง)</option>
            {storeOptions.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            ย้อนหลัง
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
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            ใกล้หมดอายุภายใน
          </span>
          <div className="flex rounded-md border p-0.5 bg-background">
            {EXP_DAYS.map((r) => (
              <button
                key={r.d}
                onClick={() => {
                  setExpDays(r.d);
                  pgLots.setPage(1);
                }}
                className={`px-2 py-1 text-xs font-medium rounded transition-colors ${expDays === r.d ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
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
            }}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> ล้างตัวกรอง
          </Button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile
          icon={Trash2}
          label={`มูลค่าของเสีย (${days} วัน)`}
          value={bath(pnl.wasteValue ?? 0)}
          tone="text-destructive"
          sub={<span>คิดเป็น {wastePct}% ของยอดขาย</span>}
        />
        <Tile
          icon={Percent}
          label="Waste% เฉลี่ย"
          value={`${wastePct}%`}
          tone={Number(wastePct) > 6 ? "text-destructive" : "text-foreground"}
          sub={<span>เกณฑ์เฝ้าระวัง &gt; 6%</span>}
        />
        <Tile
          icon={FileClock}
          label={`ล็อตใกล้หมดอายุ (≤ ${expDays} วัน)`}
          value={fmt(exp.lotCount ?? 0)}
          tone={
            (exp.lotCount ?? 0) > 0 ? "text-warning" : "text-muted-foreground"
          }
          sub={<span>มูลค่าเสี่ยง {bath(exp.totalValue ?? 0)}</span>}
        />
        <Tile
          icon={AlertTriangle}
          label="สาขา Waste สูง (> 7%)"
          value={fmt(branches.filter((b: any) => b.wastePct > 7).length)}
          tone={
            branches.some((b: any) => b.wastePct > 7)
              ? "text-destructive"
              : "text-muted-foreground"
          }
          sub={<span>ควรตรวจสอบการสั่งซื้อและเก็บสต๊อก</span>}
        />
      </div>

      {/* Branch Waste Chart + Reasons */}
      <div className="grid lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">เปรียบเทียบ Waste% รายสาขา</CardTitle>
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
                    tickFormatter={(v) => `${v}%`}
                  />
                  <Tooltip
                    formatter={(v: any) => `${v}%`}
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 10,
                      fontSize: 13,
                    }}
                  />
                  <Bar dataKey="wastePct" radius={[4, 4, 0, 0]} maxBarSize={42}>
                    {chartData.map((entry: any, idx: number) => (
                      <Cell
                        key={idx}
                        fill={
                          entry.wastePct > 7
                            ? "hsl(var(--destructive))"
                            : "hsl(var(--foreground))"
                        }
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">มูลค่าของเสียแยกตามสาเหตุ</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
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
              <p className="text-sm text-muted-foreground py-6 text-center">
                ไม่พบบันทึกของเสียในช่วงเวลานี้
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Expiring lots across DC / Branches */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <FileClock className="h-4 w-4 text-warning" /> รายการล็อตใกล้หมดอายุ
            (ภายใน {expDays} วัน)
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            มูลค่าความเสี่ยงรวม {bath(exp.totalValue ?? 0)} แยกตามคลังสินค้าและสาขา
          </p>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>สาขา / คลัง</TableHead>
              <TableHead>สินค้า / ล็อต</TableHead>
              <TableHead>วันหมดอายุ</TableHead>
              <TableHead className="text-right">คงเหลือ</TableHead>
              <TableHead className="text-right">ทุน/หน่วย</TableHead>
              <TableHead className="text-right">มูลค่าเสี่ยง</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pgLots.slice.map((l: any) => (
              <TableRow key={l.lotId}>
                <TableCell className="font-medium">{l.outlet}</TableCell>
                <TableCell>
                  <div>{l.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {l.lotCode} · {l.sku}
                  </div>
                </TableCell>
                <TableCell>
                  <div>{l.expiryDate}</div>
                  <div className="text-xs text-warning">
                    เหลือ {l.daysLeft} วัน
                  </div>
                </TableCell>
                <TableCell className="text-right num">{fmt(l.qty)}</TableCell>
                <TableCell className="text-right num">
                  {bath(l.unitCost)}
                </TableCell>
                <TableCell className="text-right num font-medium">
                  {bath(l.value)}
                </TableCell>
              </TableRow>
            ))}
            {!pgLots.slice.length && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center text-muted-foreground py-6"
                >
                  ไม่มีล็อตใกล้หมดอายุภายใน {expDays} วัน
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <Pager
          page={pgLots.page}
          pages={pgLots.pages}
          total={pgLots.total}
          onPage={pgLots.setPage}
          unit="ล็อต"
        />
      </Card>
    </div>
  );
}
