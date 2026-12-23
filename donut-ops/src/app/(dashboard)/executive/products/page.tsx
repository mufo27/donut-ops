"use client";
import { PageHeader } from "@/components/PageHeader";
import { useQueryStatus } from "@/components/QueryStatus";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  PackageSearch,
  Percent,
  AlertCircle,
  Truck,
  RotateCcw,
  Boxes,
} from "lucide-react";
import { api } from "@/lib/client";
import { bath, fmt } from "@/lib/utils";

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

export default function ExecutiveProductsPage() {
  const [days, setDays] = useState(30);
  const [franchiseeId, setFranchiseeId] = useState("");
  const [storeId, setStoreId] = useState("");
  const [orderType, setOrderType] = useState("");
  const [tab, setTab] = useState<"all" | "low" | "dead">("all");
  const [q, setQ] = useState("");

  const params = new URLSearchParams({ days: String(days) });
  if (franchiseeId) params.set("franchiseeId", franchiseeId);
  if (storeId) params.set("outletId", storeId);
  if (orderType) params.set("orderType", orderType);

  const pQuery = useQuery({
    queryKey: ["executive-products", days, franchiseeId, storeId, orderType],
    queryFn: () => api(`/reports/products-performance?${params.toString()}`),
  });

  const supQuery = useQuery({
    queryKey: ["executive-suppliers"],
    queryFn: () => api<any[]>("/reports/purchase-by-supplier"),
  });

  const { data: d } = pQuery;
  const s = d?.summary ?? {};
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

  const suppliers = supQuery.data ?? [];
  const totalPurchase = suppliers.reduce(
    (sum, item) => sum + Number(item.amount ?? 0),
    0,
  );

  const sourceList: any[] =
    tab === "all"
      ? (d?.products ?? [])
      : tab === "low"
        ? (d?.lowMargin ?? [])
        : (d?.deadStock ?? []);
  const filteredList = q.trim()
    ? sourceList.filter((item) =>
        `${item.name} ${item.sku} ${item.category}`
          .toLowerCase()
          .includes(q.trim().toLowerCase()),
      )
    : sourceList;
  const pg = usePagination(filteredList, 10);

  const hasFilter = Boolean(franchiseeId || storeId || orderType || q.trim());

  const status = useQueryStatus([pQuery]);
  if (status.blocked) return status.notice;

  return (
    <div className="space-y-6">
      {status.notice}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <PageHeader />
            <Badge variant="muted" className="gap-1">
              <PackageSearch className="h-3 w-3" /> กำไร &amp; ต้นทุนจัดซื้อ
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            วิเคราะห์กำไรรายสินค้า สินค้าค้างขาย (Dead Stock)
            และยอดจัดซื้อแยกตามซัพพลายเออร์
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
            <option value="">ทุกสาขา</option>
            {storeOptions.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name}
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
              setStoreId("");
              setOrderType("");
              setQ("");
            }}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> ล้างตัวกรอง
          </Button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile
          icon={Boxes}
          label="สินค้าที่ขายได้"
          value={`${fmt(s.soldSkuCount ?? 0)} / ${fmt(s.activeSkuCount ?? 0)}`}
          sub={<span>SKU ที่มียอดขายใน {days} วัน</span>}
        />
        <Tile
          icon={Percent}
          label="Margin เฉลี่ย"
          value={`${s.avgMarginPct ?? 0}%`}
          sub={<span>ถ่วงน้ำหนักตามยอดขายสุทธิ</span>}
        />
        <Tile
          icon={AlertCircle}
          label="สินค้าค้างขาย (Dead Stock)"
          value={fmt(s.deadStockCount ?? 0)}
          tone={
            (s.deadStockCount ?? 0) > 0
              ? "text-warning"
              : "text-muted-foreground"
          }
          sub={<span>มูลค่าทุน {bath(s.deadStockValue ?? 0)}</span>}
        />
        <Tile
          icon={Truck}
          label="ยอดจัดซื้อสะสม"
          value={bath(totalPurchase)}
          sub={<span>{fmt(suppliers.length)} ซัพพลายเออร์</span>}
        />
      </div>

      {/* Product Table with tabs */}
      <Card>
        <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex rounded-md border p-0.5 bg-background w-fit">
            {[
              { k: "all", t: `สินค้าทำกำไร (${d?.products?.length ?? 0})` },
              { k: "low", t: `Margin ต่ำ (${d?.lowMargin?.length ?? 0})` },
              { k: "dead", t: `ค้างขาย (${d?.deadStock?.length ?? 0})` },
            ].map((item) => (
              <button
                key={item.k}
                onClick={() => {
                  setTab(item.k as any);
                  pg.setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${tab === item.k ? "bg-muted text-foreground" : "text-muted-foreground hover:text-foreground"}`}
              >
                {item.t}
              </button>
            ))}
          </div>
          <Input
            placeholder="ค้นหาชื่อสินค้า / SKU / หมวด…"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              pg.setPage(1);
            }}
            className="h-8 sm:w-64 text-xs"
          />
        </CardHeader>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>สินค้า</TableHead>
              <TableHead>หมวด</TableHead>
              {tab === "dead" ? (
                <>
                  <TableHead className="text-right">คงเหลือ</TableHead>
                  <TableHead className="text-right">มูลค่าทุนค้าง</TableHead>
                </>
              ) : (
                <>
                  <TableHead className="text-right">จำนวนขาย</TableHead>
                  <TableHead className="text-right">ยอดขาย</TableHead>
                  <TableHead className="text-right">กำไรขั้นต้น</TableHead>
                  <TableHead className="text-right">Margin%</TableHead>
                </>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((p: any) => (
              <TableRow key={p.id}>
                <TableCell>
                  <div className="font-medium">{p.name}</div>
                  <div className="text-xs text-muted-foreground">{p.sku}</div>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {p.category}
                </TableCell>
                {tab === "dead" ? (
                  <>
                    <TableCell className="text-right num">
                      {fmt(p.onHand)}
                    </TableCell>
                    <TableCell className="text-right num text-warning font-medium">
                      {bath(p.stockValue)}
                    </TableCell>
                  </>
                ) : (
                  <>
                    <TableCell className="text-right num">
                      {fmt(p.qty)}
                    </TableCell>
                    <TableCell className="text-right num">
                      {bath(p.revenue)}
                    </TableCell>
                    <TableCell className="text-right num">
                      {bath(p.margin)}
                    </TableCell>
                    <TableCell
                      className={`text-right num font-medium ${tab === "low" || p.marginPct < 30 ? "text-destructive" : "text-success"}`}
                    >
                      {p.marginPct}%
                    </TableCell>
                  </>
                )}
              </TableRow>
            ))}
            {!pg.slice.length && (
              <TableRow>
                <TableCell
                  colSpan={tab === "dead" ? 4 : 6}
                  className="text-center text-muted-foreground py-6"
                >
                  ไม่พบรายการสินค้าที่ตรงกับเงื่อนไข
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
        <Pager
          page={pg.page}
          pages={pg.pages}
          total={pg.total}
          onPage={pg.setPage}
          unit="รายการ"
        />
      </Card>

      {/* Purchase by supplier */}
      <div className="grid lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">ยอดจัดซื้อแยกตามซัพพลายเออร์</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-[220px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={suppliers.slice(0, 8)}
                  layout="vertical"
                  margin={{ left: 16, right: 16 }}
                >
                  <XAxis type="number" hide />
                  <YAxis
                    type="category"
                    dataKey="supplier"
                    width={130}
                    tick={{
                      fontSize: 11,
                      fill: "hsl(var(--muted-foreground))",
                    }}
                    axisLine={false}
                    tickLine={false}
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
                  <Bar
                    dataKey="amount"
                    fill="hsl(var(--foreground))"
                    radius={[0, 4, 4, 0]}
                    maxBarSize={22}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">สัดส่วนการสั่งซื้อ</CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>ซัพพลายเออร์</TableHead>
                <TableHead className="text-right">ใบ PO</TableHead>
                <TableHead className="text-right">มูลค่ารวม</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {suppliers.map((sup: any) => (
                <TableRow key={sup.supplier}>
                  <TableCell className="font-medium">{sup.supplier}</TableCell>
                  <TableCell className="text-right num">
                    {fmt(sup.orders)}
                  </TableCell>
                  <TableCell className="text-right num">
                    {bath(sup.amount)}
                  </TableCell>
                </TableRow>
              ))}
              {!suppliers.length && (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="text-center text-muted-foreground py-6"
                  >
                    ยังไม่มีข้อมูลการจัดซื้อที่รับเข้าแล้ว
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
