"use client";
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
import { useSession } from "next-auth/react";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Percent,
  Trash2,
  Store,
  Download,
  Lightbulb,
  AlertTriangle,
  Boxes,
  FileClock,
  Gauge,
} from "lucide-react";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { bath, fmt } from "@/lib/utils";
import { toast } from "sonner";

const flagMap: Record<string, { v: any; t: string }> = {
  ok: { v: "muted", t: "ปกติ" },
  waste_high: { v: "destructive", t: "Waste สูง" },
  declining: { v: "warning", t: "ยอดลด" },
  growing: { v: "success", t: "เติบโต" },
};
const levelDot: Record<string, string> = {
  good: "text-success",
  warn: "text-warning",
  bad: "text-destructive",
  info: "text-muted-foreground",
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

export default function ExecutivePage() {
  const outlet = useOutlet();
  const [days, setDays] = useState(30);
  const { data: session } = useSession();
  const canExport = ((session?.user as any)?.permissions ?? []).includes(
    "report.export",
  );
  const dQuery = useQuery({
    queryKey: ["executive", outlet, days],
    queryFn: () =>
      api(
        `/reports/executive?days=${days}${outlet ? `&outletId=${outlet}` : ""}`,
      ),
  });

  const { data: d, isLoading } = dQuery;
  const doExport = async () => {
    try {
      const res = await fetch("/api/v1/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outletId: outlet,
          from: d?.period?.from,
          to: d?.period?.to,
        }),
      });
      if (!res.ok) throw new Error("export ล้มเหลว");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `branchflow-executive-${Date.now()}.xlsx`;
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
  const pgBranch = usePagination(d?.branches ?? [], 10);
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
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Gauge className="h-5 w-5" /> ภาพรวมผู้บริหาร
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {outlet ? "เจาะรายสาขา" : "ภาพรวมทั้งเครือข่าย"} ·{" "}
            {d?.branches?.length ?? 0} สาขา · อ่านอย่างเดียว
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.d}
                onClick={() => setDays(r.d)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${days === r.d ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                {r.t}
              </button>
            ))}
          </div>
          {canExport && (
            <Button variant="outline" onClick={doExport}>
              <Download /> Export
            </Button>
          )}
        </div>
      </div>

      {/* scorecard */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Tile
          icon={DollarSign}
          label="ยอดขาย"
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
          value={fmt(d?.branches?.length ?? 0)}
          sub={
            <span>
              {fmt(pnl.orders ?? 0)} บิล · เฉลี่ย{" "}
              {bath(pnl.orders ? pnl.revenue / pnl.orders : 0)}/บิล
            </span>
          }
        />
      </div>

      {/* P&L + splits */}
      <div className="grid lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5">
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

        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">สัดส่วนช่องทางขาย</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 pt-2">
            {[
              ["ขายปลีก", ch.retailShare, "bg-foreground"],
              ["ขายส่ง", ch.wholesaleShare, "bg-muted-foreground"],
            ].map(([l, v, cls]: any) => (
              <div key={l}>
                <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                  <span>{l}</span>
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
                        borderRadius: 10,
                        fontSize: 13,
                      }}
                    />
                    <Bar
                      dataKey="revenue"
                      radius={[0, 4, 4, 0]}
                      maxBarSize={20}
                    >
                      <Cell fill="hsl(var(--foreground))" />
                      <Cell fill="hsl(var(--muted-foreground))" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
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

      {/* branch ranking */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">จัดอันดับสาขา</CardTitle>
          <p className="text-xs text-muted-foreground">
            กำไรดำเนินงานหักต้นทุน ของเสีย และค่าใช้จ่ายที่บันทึกไว้ ·
            ค่าสิทธิ์ประเมินจากยอดขายสุทธิคูณอัตราปัจจุบัน แสดงแยกเพื่อประกอบการพิจารณา
          </p>
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>สาขา</TableHead>
              <TableHead>แฟรนไชส์ซี</TableHead>
              <TableHead className="text-right">ยอดขาย</TableHead>
              <TableHead className="text-right">กำไรดำเนินงาน</TableHead>
              <TableHead className="text-right">ค่าสิทธิ์ประมาณการ</TableHead>
              <TableHead className="text-right">Margin%</TableHead>
              <TableHead className="text-right">Waste%</TableHead>
              <TableHead className="text-right">โตเทียบช่วง</TableHead>
              <TableHead>สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pgBranch.slice.map((b: any) => (
              <TableRow key={b.id}>
                <TableCell>
                  <div className="font-medium">{b.name}</div>
                  <div className="text-xs text-muted-foreground">{b.type}</div>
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
                <TableCell className="text-right num">{b.marginPct}%</TableCell>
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
              </TableRow>
            ))}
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

      {/* product margin */}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <div className="border-b px-5 py-3.5 font-semibold text-sm">
            กำไรสูงสุด (ตามเมนู)
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>เมนู</TableHead>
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
          <div className="border-b px-5 py-3.5 font-semibold text-sm">
            Margin ต่ำ (ควรทบทวน)
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>เมนู</TableHead>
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

      {/* alerts */}
      <div className="grid sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <FileClock className="h-5 w-5 text-warning" />
            <div>
              <div className="text-2xl font-semibold num">
                {d?.alerts?.expiringCount ?? 0}
              </div>
              <div className="text-xs text-muted-foreground">สินค้าใกล้หมดอายุ</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <Boxes className="h-5 w-5 text-destructive" />
            <div>
              <div className="text-2xl font-semibold num">
                {d?.alerts?.lowStock?.length ?? 0}
              </div>
              <div className="text-xs text-muted-foreground">ต่ำกว่าจุดสั่งซื้อ</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4 flex items-center gap-3">
            <AlertTriangle className="h-5 w-5 text-muted-foreground" />
            <div>
              <div className="text-2xl font-semibold num">
                {(d?.alerts?.pendingPO ?? 0) + (d?.alerts?.pendingDO ?? 0)}
              </div>
              <div className="text-xs text-muted-foreground">
                PO/DO รอดำเนินการ
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
      {d?.wasteReasons?.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">มูลค่าของเสียแยกตามสาเหตุ</CardTitle>
          </CardHeader>
          <CardContent>
            {d.wasteReasons.map((w: { reason: string; cost: number }) => (
              <div
                key={w.reason}
                className="flex justify-between border-b py-2 text-sm"
              >
                <span>{w.reason}</span>
                <strong>{bath(w.cost)}</strong>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
