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
  Clock,
  AlertTriangle,
  CheckCircle2,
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

type FilterMode = "all" | "variance" | "pending";

export default function ShiftsPage() {
  const outlet = useOutlet();
  const viewScope = useViewScope();
  const [filter, setFilter] = useState<FilterMode>("all");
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
    queryKey: ["shifts-history", qs],
    queryFn: () =>
      api<{ active: any; history: any[] }>(`/shifts${qs ? `?${qs}` : ""}`),
    enabled: !isDc,
  });
  const { data } = dataQueryState;

  const allRows = (data?.history ?? []) as any[];
  const varianceCount = allRows.filter(
    (s) => Math.abs(Number(s.variance ?? 0)) > 0.001,
  ).length;
  const pendingCount = allRows.filter((s) => !s.approvedAt).length;
  const netVariance = allRows.reduce(
    (sum, s) => sum + Number(s.variance ?? 0),
    0,
  );

  const filteredRows = allRows.filter((s) => {
    if (filter === "variance") return Math.abs(Number(s.variance ?? 0)) > 0.001;
    if (filter === "pending") return !s.approvedAt;
    return true;
  });

  const search = useSearch(filteredRows);
  const pg = usePagination(search.rows, 15, search.q + filter);

  if (isDc) {
    return (
      <div className="space-y-5">
        <div>
          <PageHeader />
          <p className="text-sm text-muted-foreground mt-1">
            ตรวจสอบประวัติกะเงินสดที่ปิดแล้ว (อ่านอย่างเดียว)
          </p>
        </div>
        <Card>
          <CardContent className="p-8 text-center space-y-2">
            <Warehouse className="mx-auto h-8 w-8 text-muted-foreground opacity-60" />
            <div className="font-medium">
              {curOutlet.name} เป็นศูนย์กระจายสินค้า (DC)
            </div>
            <p className="text-sm text-muted-foreground">
              คลังกลางไม่มีกะเงินสดหน้าร้าน กรุณาเลือกสาขาขายหรือเลือก{" "}
              <span className="font-medium text-foreground">
                “ทุกสาขา (เครือข่าย)”
              </span>{" "}
              จากเมนูมุมซ้ายบนเพื่อดูประวัติกะเงินสด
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
          ตรวจสอบประวัติกะเงินสดที่ปิดแล้ว (อ่านอย่างเดียว) — ยอดคาดหวัง ยอดนับจริง
          และผลต่างเงินสดรายสาขา
        </p>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-3">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[13px] font-medium">กะที่ปิดแล้ว</span>
              <Clock className="h-4 w-4" />
            </div>
            <div className="mt-3 text-2xl font-semibold num">
              {fmt(allRows.length)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              {outlet ? "สาขาที่เลือก" : "ทั้งเครือข่าย (ล่าสุด 100 กะ)"}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[13px] font-medium">กะที่มีเงินขาด/เกิน</span>
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div
              className={`mt-3 text-2xl font-semibold num ${varianceCount > 0 ? "text-warning" : ""}`}
            >
              {fmt(varianceCount)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              ผลต่างไม่เท่ากับ ฿0
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[13px] font-medium">ผลต่างสุทธิ</span>
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div
              className={`mt-3 text-2xl font-semibold num ${
                netVariance < 0
                  ? "text-destructive"
                  : netVariance > 0
                    ? "text-success"
                    : ""
              }`}
            >
              {bath(netVariance)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              นับจริง − คาดหวัง
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-[13px] font-medium">รออนุมัติกะ</span>
              <CheckCircle2 className="h-4 w-4" />
            </div>
            <div className="mt-3 text-2xl font-semibold num">
              {fmt(pendingCount)}
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              รอผู้จัดการร้านตรวจยืนยัน
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { key: "all", label: "ทั้งหมด" },
              { key: "variance", label: `มีผลต่าง (${varianceCount})` },
              { key: "pending", label: `รออนุมัติ (${pendingCount})` },
            ].map((item) => (
              <Button
                key={item.key}
                size="sm"
                variant={filter === item.key ? "default" : "outline"}
                onClick={() => setFilter(item.key as FilterMode)}
              >
                {item.label}
              </Button>
            ))}
          </div>
          {allRows.length > 0 && (
            <SearchInput
              value={search.q}
              onChange={search.setQ}
              placeholder="ค้นหาสาขา/ผู้ปิดกะ/ผู้อนุมัติ…"
              className="w-60"
            />
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="whitespace-nowrap">ปิดกะเมื่อ</TableHead>
              <TableHead>สาขา</TableHead>
              <TableHead>ผู้ปิดกะ</TableHead>
              <TableHead className="text-right whitespace-nowrap">
                เงินเปิดกะ
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">
                ขายเงินสด
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">
                คาดหวัง
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">
                นับจริง
              </TableHead>
              <TableHead className="text-right whitespace-nowrap">
                ขาด/เกิน
              </TableHead>
              <TableHead className="whitespace-nowrap">สถานะอนุมัติ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((s: any) => {
              const v = Number(s.variance ?? 0);
              return (
                <TableRow
                  key={s.id}
                  tabIndex={0}
                  className="cursor-pointer hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  onClick={() => setDetail(s)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setDetail(s);
                    }
                  }}
                >
                  <TableCell className="text-xs text-muted-foreground num whitespace-nowrap">
                    {s.closedAt ? dt(s.closedAt) : "—"}
                  </TableCell>
                  <TableCell className="font-medium whitespace-nowrap">
                    {s.outlet ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm whitespace-nowrap">
                    {s.cashier ?? "—"}
                  </TableCell>
                  <TableCell className="text-right num">
                    {bath(Number(s.opening ?? 0))}
                  </TableCell>
                  <TableCell className="text-right num">
                    {bath(Number(s.cash ?? 0))}
                  </TableCell>
                  <TableCell className="text-right num">
                    {bath(Number(s.expected ?? 0))}
                  </TableCell>
                  <TableCell className="text-right num font-medium">
                    {bath(Number(s.counted ?? 0))}
                  </TableCell>
                  <TableCell
                    className={`text-right num font-medium whitespace-nowrap ${
                      v < 0
                        ? "text-destructive"
                        : v > 0
                          ? "text-success"
                          : "text-muted-foreground"
                    }`}
                  >
                    {bath(v)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {s.approvedAt ? (
                      <Badge variant="success">
                        อนุมัติแล้ว{s.approver ? ` · ${s.approver}` : ""}
                      </Badge>
                    ) : (
                      <Badge variant="warning">รออนุมัติ</Badge>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
            {allRows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={9}
                  className="text-center text-muted-foreground py-10"
                >
                  <Clock className="mx-auto mb-2 h-6 w-6 opacity-40" />
                  ยังไม่มีประวัติกะที่ปิดแล้ว
                </TableCell>
              </TableRow>
            )}
            {allRows.length > 0 && search.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={9}
                  className="text-center text-muted-foreground py-10"
                >
                  ไม่พบกะที่ตรงกับเงื่อนไขที่เลือก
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
          unit="กะ"
        />
      </Card>

      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {detail && (
            <>
              <DialogHeader className="pr-8">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <DialogTitle>รายละเอียดกะเงินสด</DialogTitle>
                  {detail.approvedAt ? (
                    <Badge variant="success">อนุมัติแล้ว</Badge>
                  ) : (
                    <Badge variant="warning">รออนุมัติ</Badge>
                  )}
                </div>
                <DialogDescription>
                  เปิดกะ {detail.openedAt ? dt(detail.openedAt) : "—"} · ปิดกะ{" "}
                  {detail.closedAt ? dt(detail.closedAt) : "—"}
                </DialogDescription>
              </DialogHeader>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5">
                  <Store className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] text-muted-foreground">สาขา</p>
                    <p className="text-sm font-medium">
                      {detail.outlet ?? "—"}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5">
                  <User className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[11px] text-muted-foreground">
                      ผู้ปิดกะ / ผู้อนุมัติ
                    </p>
                    <p className="text-sm font-medium">
                      {detail.cashier ?? "—"}
                      {detail.approver ? ` · อนุมัติโดย ${detail.approver}` : ""}
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border bg-muted/20 px-4 py-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">เงินทอนเปิดกะ</span>
                  <span className="num">
                    {bath(Number(detail.opening ?? 0))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ยอดขายเงินสด</span>
                  <span className="num">{bath(Number(detail.cash ?? 0))}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ยอดโอน</span>
                  <span className="num">
                    {bath(Number(detail.transfer ?? 0))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ยอดบัตร</span>
                  <span className="num">{bath(Number(detail.card ?? 0))}</span>
                </div>
                <div className="flex justify-between border-t pt-2">
                  <span className="text-muted-foreground">
                    เงินสดคาดหวังในลิ้นชัก
                  </span>
                  <span className="num font-medium">
                    {bath(Number(detail.expected ?? 0))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">ยอดนับจริง</span>
                  <span className="num font-medium">
                    {bath(Number(detail.counted ?? 0))}
                  </span>
                </div>
                <div className="flex justify-between border-t pt-2 font-semibold">
                  <span>ผลต่าง (เงินขาด/เกิน)</span>
                  <span
                    className={`num ${
                      Number(detail.variance ?? 0) < 0
                        ? "text-destructive"
                        : Number(detail.variance ?? 0) > 0
                          ? "text-success"
                          : ""
                    }`}
                  >
                    {bath(Number(detail.variance ?? 0))}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  รายการเงินเข้า/ออกระหว่างกะ ({detail.entries?.length ?? 0})
                </h4>
                {(detail.entries ?? []).length === 0 ? (
                  <p className="text-sm text-muted-foreground rounded-lg border px-4 py-3">
                    ไม่มีรายการนำเงินเข้าหรือออกระหว่างกะ
                  </p>
                ) : (
                  <div className="rounded-lg border overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/40 hover:bg-muted/40">
                          <TableHead>เวลา</TableHead>
                          <TableHead>เหตุผล/หมายเหตุ</TableHead>
                          <TableHead className="text-right">จำนวนเงิน</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {detail.entries.map((entry: any) => (
                          <TableRow key={entry.id}>
                            <TableCell className="text-xs text-muted-foreground num whitespace-nowrap">
                              {dt(entry.createdAt)}
                            </TableCell>
                            <TableCell className="text-sm">
                              {entry.note}
                            </TableCell>
                            <TableCell
                              className={`text-right num font-medium ${
                                Number(entry.amount) < 0
                                  ? "text-destructive"
                                  : "text-success"
                              }`}
                            >
                              {bath(Number(entry.amount))}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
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
