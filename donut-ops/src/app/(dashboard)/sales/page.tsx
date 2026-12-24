"use client";
import { queryFailure } from "@/components/QueryStatus";
import { useState } from "react";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CalendarClock,
  CreditCard,
  FileText,
  Store,
  User,
  Warehouse,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { useOutlet, useViewScope } from "@/hooks/useOutlet";
import { scopeParams } from "@/lib/outletStore";
import { bath, dt, fmt } from "@/lib/utils";
import { usePagination, Pager } from "@/components/Pager";
import { SearchInput, useSearch } from "@/components/Search";

const PAY_LABEL: Record<string, string> = {
  CASH: "เงินสด",
  TRANSFER: "โอนเงิน",
  CARD: "บัตร",
};

const TYPE_LABEL: Record<string, string> = {
  RETAIL: "ขายปลีก",
  WHOLESALE: "ขายส่ง",
};

type SaleFilter = "ALL" | "RETAIL" | "WHOLESALE" | "VOID";

export default function SalesHistoryPage() {
  const outlet = useOutlet();
  const viewScope = useViewScope();
  const [filter, setFilter] = useState<SaleFilter>("ALL");
  const [detail, setDetail] = useState<any>(null);

  const mineQueryState = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
  });
  const { data: mine } = mineQueryState;
  const curOutlet = (mine?.outlets ?? []).find((o: any) => o.id === outlet);
  const isDc = curOutlet?.type === "DISTRIBUTION_CENTER";
  const qs = scopeParams(viewScope).toString();

  const dataQueryState = useQuery({
    queryKey: ["sales-audit", qs],
    queryFn: () => api<any[]>(`/sales${qs ? `?${qs}` : ""}`),
    enabled: !isDc,
  });
  const { data } = dataQueryState;

  const allRows = (data ?? []) as any[];
  const paidRows = allRows.filter((r) => r.status === "PAID");
  const voidRows = allRows.filter((r) => r.status === "VOID");
  const paidTotal = paidRows.reduce((s, r) => s + Number(r.total), 0);
  const voidTotal = voidRows.reduce((s, r) => s + Number(r.total), 0);

  const filtered = allRows.filter((r) => {
    if (filter === "RETAIL") return r.orderType === "RETAIL";
    if (filter === "WHOLESALE") return r.orderType === "WHOLESALE";
    if (filter === "VOID") return r.status === "VOID";
    return true;
  });

  const search = useSearch(filtered);
  const pg = usePagination(search.rows, 15, search.q + filter);

  if (isDc) {
    return (
      <div className="space-y-5">
        <div>
          <PageHeader />
          <p className="text-sm text-muted-foreground mt-1">
            ตรวจสอบรายการบิลขายปลีก ขายส่ง และบิลที่ถูกยกเลิก (อ่านอย่างเดียว)
          </p>
        </div>
        <Card>
          <CardContent className="p-8 text-center space-y-2">
            <Warehouse className="mx-auto h-8 w-8 text-muted-foreground opacity-60" />
            <div className="font-medium">
              {curOutlet.name} เป็นศูนย์กระจายสินค้า (DC)
            </div>
            <p className="text-sm text-muted-foreground">
              คลังกลางไม่มีการขายปลีกหน้าร้าน กรุณาเลือกสาขาขายหรือเลือก{" "}
              <span className="font-medium text-foreground">
                “ทุกสาขา (เครือข่าย)”
              </span>{" "}
              จากเมนูมุมซ้ายบนเพื่อตรวจสอบบิลขาย
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const failure = queryFailure([mineQueryState, dataQueryState]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div>
        <PageHeader />
        <p className="text-sm text-muted-foreground mt-1">
          ตรวจสอบรายการบิลขายปลีก ขายส่ง และบิลที่ถูกยกเลิก (อ่านอย่างเดียว)
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-5">
            <div className="text-[13px] font-medium text-muted-foreground">
              ยอดขายสุทธิ (ชำระแล้ว)
            </div>
            <div className="mt-2 text-2xl font-semibold num">
              {bath(paidTotal)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {fmt(paidRows.length)} บิล (จากล่าสุด 200 บิล)
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-[13px] font-medium text-muted-foreground">
              บิลขายส่ง
            </div>
            <div className="mt-2 text-2xl font-semibold num">
              {fmt(allRows.filter((r) => r.orderType === "WHOLESALE").length)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              ปลีก {fmt(allRows.filter((r) => r.orderType === "RETAIL").length)}{" "}
              บิล
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="text-[13px] font-medium text-muted-foreground">
              บิลยกเลิก (VOID)
            </div>
            <div
              className={`mt-2 text-2xl font-semibold num ${voidRows.length > 0 ? "text-destructive" : ""}`}
            >
              {bath(voidTotal)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {fmt(voidRows.length)} บิล
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { key: "ALL", label: "ทั้งหมด" },
              { key: "RETAIL", label: "ขายปลีก" },
              { key: "WHOLESALE", label: "ขายส่ง" },
              { key: "VOID", label: `ยกเลิก (${voidRows.length})` },
            ].map((item) => (
              <Button
                key={item.key}
                size="sm"
                variant={filter === item.key ? "default" : "outline"}
                onClick={() => setFilter(item.key as SaleFilter)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          {allRows.length > 0 && (
            <SearchInput
              value={search.q}
              onChange={search.setQ}
              placeholder="ค้นหาเลขที่/สาขา/ผู้ขาย/ลูกค้า…"
              className="w-60"
            />
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="whitespace-nowrap">เลขที่</TableHead>
              <TableHead className="whitespace-nowrap">ประเภท</TableHead>
              <TableHead>สาขา</TableHead>
              <TableHead>ผู้ขาย / ลูกค้า</TableHead>
              <TableHead className="whitespace-nowrap">วิธีชำระ</TableHead>
              <TableHead className="whitespace-nowrap">สถานะ</TableHead>
              <TableHead className="text-right whitespace-nowrap">
                ยอดสุทธิ
              </TableHead>
              <TableHead className="whitespace-nowrap">วันที่</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((o: any) => (
              <TableRow
                key={o.id}
                tabIndex={0}
                className="cursor-pointer hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                onClick={() => setDetail(o)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetail(o);
                  }
                }}
              >
                <TableCell className="font-medium num whitespace-nowrap">
                  {o.code}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Badge variant="muted">
                    {TYPE_LABEL[o.orderType] ?? o.orderType}
                  </Badge>
                </TableCell>
                <TableCell className="text-sm whitespace-nowrap">
                  {o.outlet ?? "—"}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {o.cashier ?? "—"}
                  {o.customer ? ` · ${o.customer}` : ""}
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  {PAY_LABEL[o.paymentMethod] ?? o.paymentMethod}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  {o.status === "PAID" ? (
                    <Badge variant="success">ชำระแล้ว</Badge>
                  ) : (
                    <Badge variant="destructive">ยกเลิก</Badge>
                  )}
                </TableCell>
                <TableCell
                  className={`text-right num font-medium whitespace-nowrap ${
                    o.status === "VOID"
                      ? "line-through text-muted-foreground"
                      : ""
                  }`}
                >
                  {bath(Number(o.total))}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground num whitespace-nowrap">
                  {dt(o.createdAt)}
                </TableCell>
              </TableRow>
            ))}
            {allRows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-10"
                >
                  <FileText className="mx-auto mb-2 h-6 w-6 opacity-40" />
                  ยังไม่มีรายการบิลขาย
                </TableCell>
              </TableRow>
            )}
            {allRows.length > 0 && search.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-10"
                >
                  ไม่พบข้อมูลที่ตรงกับเงื่อนไขที่เลือก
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
          unit="บิล"
        />
      </Card>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {detail && (
            <>
              <DialogHeader className="pr-8">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <DialogTitle className="num text-xl">
                    {detail.code}
                  </DialogTitle>
                  <Badge variant="muted">
                    {TYPE_LABEL[detail.orderType] ?? detail.orderType}
                  </Badge>
                  {detail.status === "PAID" ? (
                    <Badge variant="success">ชำระแล้ว</Badge>
                  ) : (
                    <Badge variant="destructive">ยกเลิก</Badge>
                  )}
                </div>
                <DialogDescription>
                  {detail.customer ? `ลูกค้า: ${detail.customer}` : "ลูกค้าทั่วไป"}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5">
                  <Store className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">สาขา</p>
                    <p className="text-sm font-medium truncate">
                      {detail.outlet ?? "—"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5">
                  <User className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">ผู้ขาย</p>
                    <p className="text-sm font-medium truncate">
                      {detail.cashier ?? "—"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5">
                  <CreditCard className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">
                      วิธีชำระ / วันที่
                    </p>
                    <p className="text-sm font-medium">
                      {PAY_LABEL[detail.paymentMethod] ?? detail.paymentMethod}
                    </p>
                    <p className="text-xs text-muted-foreground num inline-flex items-center gap-1 mt-0.5">
                      <CalendarClock className="h-3 w-3 shrink-0" />
                      {dt(detail.createdAt)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  รายการสินค้า
                </h4>
                <div className="rounded-lg border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead>สินค้า</TableHead>
                        <TableHead className="text-right w-24">จำนวน</TableHead>
                        <TableHead className="text-right w-28">
                          ราคา/ชิ้น
                        </TableHead>
                        <TableHead className="text-right w-28">รวม</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(detail.itemDetail ?? []).map((i: any, idx: number) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium text-sm">
                            {i.name}
                          </TableCell>
                          <TableCell className="text-right num">
                            {fmt(i.qty)}
                          </TableCell>
                          <TableCell className="text-right num text-muted-foreground">
                            {bath(i.unitPrice)}
                          </TableCell>
                          <TableCell className="text-right num font-medium">
                            {bath(Number(i.qty) * Number(i.unitPrice))}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div className="rounded-lg border bg-muted/20 px-4 py-3 space-y-1.5 text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>ยอดรวมสินค้า</span>
                  <span className="num">
                    {bath(detail.subtotal ?? detail.total)}
                  </span>
                </div>
                {detail.discount > 0 && (
                  <div className="flex justify-between text-destructive">
                    <span>
                      ส่วนลด
                      {detail.promoApplied ? ` (${detail.promoApplied})` : ""}
                    </span>
                    <span className="num">-{bath(detail.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t pt-2 font-semibold text-base">
                  <span>ยอดสุทธิ</span>
                  <span className="num">{bath(detail.total)}</span>
                </div>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={() => setDetail(null)}>
                  ปิด
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
