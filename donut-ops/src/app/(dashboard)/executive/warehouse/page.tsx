"use client";
import { PageHeader } from "@/components/PageHeader";
import { useQueryStatus } from "@/components/QueryStatus";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useQuery } from "@tanstack/react-query";
import {
  Warehouse,
  Boxes,
  FileClock,
  AlertTriangle,
  Truck,
  PackageCheck,
  Trash2,
  ClipboardList,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/client";
import { bath, fmt } from "@/lib/utils";

const RANGES = [
  { d: 7, t: "7 วัน" },
  { d: 30, t: "30 วัน" },
  { d: 90, t: "90 วัน" },
];

const PO_STATUS: Record<string, { t: string; v: any }> = {
  DRAFT: { t: "รออนุมัติ", v: "warning" },
  APPROVED: { t: "รอรับเข้า", v: "muted" },
  RECEIVED: { t: "รับเข้าแล้ว", v: "success" },
  CANCELLED: { t: "ยกเลิก", v: "destructive" },
};

const DO_STATUS: Record<string, { t: string; v: any }> = {
  DRAFT: { t: "รอจัดส่ง", v: "warning" },
  DISPATCHED: { t: "กำลังส่ง", v: "muted" },
  RECEIVED: { t: "ส่งถึงแล้ว", v: "success" },
  CANCELLED: { t: "ยกเลิก", v: "destructive" },
};

const TRIP_STATUS: Record<string, { t: string; v: any }> = {
  PLANNED: { t: "วางแผนแล้ว", v: "muted" },
  DEPARTED: { t: "กำลังเดินทาง", v: "warning" },
};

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

export default function ExecutiveWarehousePage() {
  const [days, setDays] = useState(30);
  const [dcId, setDcId] = useState<string>("");

  const dQuery = useQuery({
    queryKey: ["executive-warehouse", dcId, days],
    queryFn: () =>
      api(`/reports/warehouse?days=${days}${dcId ? `&dcId=${dcId}` : ""}`),
  });

  const { data: d } = dQuery;
  const k = d?.kpis ?? {};
  const dcs: any[] = d?.dcs ?? [];

  const status = useQueryStatus([dQuery]);
  if (status.blocked) return status.notice;

  return (
    <div className="space-y-6">
      {status.notice}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <PageHeader />
            <Badge variant="muted" className="gap-1">
              <Warehouse className="h-3 w-3" /> ศูนย์กระจายสินค้า (DC)
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            สถานะสต๊อก ล็อตใกล้หมดอายุ (FEFO) ใบสั่งซื้อ/จัดส่ง และรอบส่ง · อ่านอย่างเดียว
          </p>
        </div>
      </div>

      {/* inline filter bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card p-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            คลังสินค้า (DC)
          </span>
          <select
            value={dcId}
            onChange={(e) => setDcId(e.target.value)}
            className="h-8 min-w-[200px] rounded-md border bg-background px-2.5 text-xs"
          >
            <option value="">ทุกคลัง DC ({dcs.length})</option>
            {dcs.map((dc) => (
              <option key={dc.id} value={dc.id}>
                {dc.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">
            ช่วงเวลา
          </span>
          <div className="flex max-w-full flex-wrap rounded-md border p-0.5 bg-background">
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
        {dcId && (
          <Button
            variant="ghost"
            size="sm"
            className="h-8 text-xs ml-auto"
            onClick={() => setDcId("")}
          >
            <RotateCcw className="h-3.5 w-3.5 mr-1" /> ล้างตัวกรอง
          </Button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-3">
        <Tile
          icon={Boxes}
          label="มูลค่าสต๊อกคลัง"
          value={bath(k.stockValue ?? 0)}
          sub={
            <span>
              {fmt(k.skuCount ?? 0)} SKU · {fmt(k.totalUnits ?? 0)} หน่วย
            </span>
          }
        />
        <Tile
          icon={FileClock}
          label="ใกล้หมดอายุ (≤ 5 วัน)"
          value={fmt(k.expiringCount ?? 0)}
          tone={
            (k.expiringCount ?? 0) > 0
              ? "text-warning"
              : "text-muted-foreground"
          }
          sub={<span>มูลค่า {bath(k.expiringValue ?? 0)}</span>}
        />
        <Tile
          icon={AlertTriangle}
          label="ต่ำกว่าจุดสั่งซื้อ"
          value={fmt(k.lowStockCount ?? 0)}
          tone={
            (k.lowStockCount ?? 0) > 0
              ? "text-destructive"
              : "text-muted-foreground"
          }
          sub={<span>รายการต้องเติมสต๊อก</span>}
        />
        <Tile
          icon={ClipboardList}
          label="งานค้าง (PO / DO / คำขอ)"
          value={fmt(
            (k.pendingPO ?? 0) + (k.pendingDO ?? 0) + (k.pendingRequests ?? 0),
          )}
          sub={
            <span>
              PO {k.pendingPO ?? 0} · DO {k.pendingDO ?? 0} · คำขอ{" "}
              {k.pendingRequests ?? 0}
            </span>
          }
        />
        <Tile
          icon={Trash2}
          label={`ของเสียคลัง (${days} วัน)`}
          value={bath(k.wasteValue ?? 0)}
          tone={
            (k.expiredCount ?? 0) > 0
              ? "text-destructive"
              : "text-muted-foreground"
          }
          sub={
            <span>
              หมดอายุค้างคลัง {fmt(k.expiredCount ?? 0)} ล็อต (
              {bath(k.expiredValue ?? 0)})
            </span>
          }
        />
      </div>

      {/* Expiring lots + Low stock */}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileClock className="h-4 w-4 text-warning" /> ล็อตใกล้หมดอายุ (≤ 5
              วัน)
            </CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>สินค้า / ล็อต</TableHead>
                <TableHead>วันหมดอายุ</TableHead>
                <TableHead className="text-right">คงเหลือ</TableHead>
                <TableHead className="text-right">มูลค่า</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(d?.expiringLots ?? []).map((l: any) => (
                <TableRow key={l.id}>
                  <TableCell>
                    <div className="font-medium">{l.productName}</div>
                    <div className="text-xs text-muted-foreground">
                      {l.lotCode}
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
                    {bath(l.value)}
                  </TableCell>
                </TableRow>
              ))}
              {!(d?.expiringLots ?? []).length && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-center text-muted-foreground py-6"
                  >
                    ไม่มีล็อตใกล้หมดอายุในช่วง 5 วันข้างหน้า
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-destructive" />{" "}
              สินค้าต่ำกว่าจุดสั่งซื้อ
            </CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>สินค้า</TableHead>
                <TableHead className="text-right">คงเหลือ</TableHead>
                <TableHead className="text-right">จุดสั่งซื้อ (Min)</TableHead>
                <TableHead className="text-right">ควรเติม</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(d?.lowStockItems ?? []).map((it: any) => (
                <TableRow key={it.id}>
                  <TableCell>
                    <div className="font-medium">{it.productName}</div>
                    <div className="text-xs text-muted-foreground">
                      {it.sku}
                    </div>
                  </TableCell>
                  <TableCell className="text-right num text-destructive font-medium">
                    {fmt(it.available)}
                  </TableCell>
                  <TableCell className="text-right num">
                    {fmt(it.minQty)}
                  </TableCell>
                  <TableCell className="text-right num">
                    {fmt(it.deficit)}
                  </TableCell>
                </TableRow>
              ))}
              {!(d?.lowStockItems ?? []).length && (
                <TableRow>
                  <TableCell
                    colSpan={4}
                    className="text-center text-muted-foreground py-6"
                  >
                    สินค้าทั้งหมดอยู่เหนือจุดสั่งซื้อ
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>
      </div>

      {/* PO / DO / Trips */}
      <div className="grid lg:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <PackageCheck className="h-4 w-4" /> PO รอดำเนินการ
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              รับเข้าแล้ว {fmt(k.receivedPoCount ?? 0)} ใบ ({days} วัน ·{" "}
              {bath(k.receivedPoValue ?? 0)})
            </p>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>เลขที่ / ผู้ขาย</TableHead>
                <TableHead className="text-right">มูลค่า</TableHead>
                <TableHead>สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(d?.recentPos ?? []).map((p: any) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <div className="font-medium text-xs">{p.code}</div>
                    <div className="text-xs text-muted-foreground">
                      {p.supplierName}
                    </div>
                  </TableCell>
                  <TableCell className="text-right num text-xs">
                    {bath(p.totalCost)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={PO_STATUS[p.status]?.v ?? "muted"}>
                      {PO_STATUS[p.status]?.t ?? p.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {!(d?.recentPos ?? []).length && (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="text-center text-muted-foreground py-6"
                  >
                    ไม่มี PO ค้างดำเนินการ
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Truck className="h-4 w-4" /> DO รอส่ง / กำลังส่ง
            </CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>เลขที่ / ปลายทาง</TableHead>
                <TableHead className="text-right">จำนวน</TableHead>
                <TableHead>สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(d?.recentDos ?? []).map((item: any) => (
                <TableRow key={item.id}>
                  <TableCell>
                    <div className="font-medium text-xs">{item.code}</div>
                    <div className="text-xs text-muted-foreground">
                      {item.toOutletName}
                    </div>
                  </TableCell>
                  <TableCell className="text-right num text-xs">
                    {fmt(item.totalQty)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={DO_STATUS[item.status]?.v ?? "muted"}>
                      {DO_STATUS[item.status]?.t ?? item.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {!(d?.recentDos ?? []).length && (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="text-center text-muted-foreground py-6"
                  >
                    ไม่มี DO ค้างจัดส่ง
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Truck className="h-4 w-4" /> รอบส่งที่กำลังดำเนินการ
            </CardTitle>
          </CardHeader>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>สายทาง / คนขับ</TableHead>
                <TableHead className="text-right">DO</TableHead>
                <TableHead>สถานะ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(d?.trips ?? []).map((t: any) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <div className="font-medium text-xs">{t.routeName}</div>
                    <div className="text-xs text-muted-foreground">
                      {t.code} · {t.driverName}
                    </div>
                  </TableCell>
                  <TableCell className="text-right num text-xs">
                    {fmt(t.dispatchCount)}
                  </TableCell>
                  <TableCell>
                    <Badge variant={TRIP_STATUS[t.status]?.v ?? "muted"}>
                      {TRIP_STATUS[t.status]?.t ?? t.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {!(d?.trips ?? []).length && (
                <TableRow>
                  <TableCell
                    colSpan={3}
                    className="text-center text-muted-foreground py-6"
                  >
                    ไม่มีรอบส่งที่กำลังดำเนินการ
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
