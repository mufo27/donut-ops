"use client";
import { queryFailure } from "@/components/QueryStatus";
import { PageHeader } from "@/components/PageHeader";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { hasPerm } from "@/lib/rbac";
import { fmt, dt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { SearchInput, useSearch } from "@/components/Search";

const MV: Record<string, { v: any; t: string }> = {
  IN: { v: "success", t: "รับเข้า" },
  OUT: { v: "destructive", t: "จ่ายออก" },
  ADJUST: { v: "secondary", t: "ปรับ" },
  WASTE: { v: "warning", t: "สินค้าเสีย" },
  TRANSFER_OUT: { v: "muted", t: "ส่งออก" },
  TRANSFER_IN: { v: "muted", t: "รับโอน" },
};

export default function StockPage() {
  const outlet = useOutlet();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const showCost = hasPerm(session?.user.permissions, "cost.read");
  const canAdjust = hasPerm(
    (session?.user as any)?.permissions,
    "stock.adjust",
  );
  const [adj, setAdj] = useState<any>(null);
  const [form, setForm] = useState<any>({
    lotId: "",
    mode: "set",
    value: 0,
    reason: "",
  });
  const levelsQueryState = useQuery({
    queryKey: ["stock", outlet],
    queryFn: () => api(`/stock${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: levels, isLoading } = levelsQueryState;
  const lotsQueryState = useQuery({
    queryKey: ["lots", outlet],
    queryFn: () => api(`/stock/lots${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: lots } = lotsQueryState;
  const movesQueryState = useQuery({
    queryKey: ["moves", outlet],
    queryFn: () =>
      api(`/stock/movements${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: moves } = movesQueryState;
  // lot ของรายการที่กำลังปรับ (เลือก lot ที่จะแก้)
  const adjLotsQueryState = useQuery({
    queryKey: ["adj-lots", adj?.outletId, adj?.productId],
    queryFn: () =>
      api(
        `/stock/lots?outletId=${adj.outletId}&productId=${adj.productId}&includeZero=1`,
      ),
    enabled: !!adj,
  });
  const { data: adjLots } = adjLotsQueryState;
  const sLevels = useSearch((levels ?? []) as any[]);
  const sLots = useSearch((lots ?? []) as any[]);
  const sMoves = useSearch((moves ?? []) as any[]);
  const pgLevels = usePagination(sLevels.rows, 12, sLevels.q);
  const pgLots = usePagination(sLots.rows, 12, sLots.q);
  const pgMoves = usePagination(sMoves.rows, 15, sMoves.q);

  const save = useMutation({
    mutationFn: () =>
      api("/stock/adjust", {
        method: "POST",
        body: JSON.stringify({
          outletId: adj.outletId,
          productId: adj.productId,
          lotId: form.lotId,
          mode: form.mode,
          value: form.value,
          reason: form.reason,
        }),
      }),
    onSuccess: () => {
      toast.success("ปรับสต๊อกเรียบร้อย", {
        description: "จำนวนคงเหลือและประวัติการเคลื่อนไหวถูกอัปเดตแล้ว",
      });
      setAdj(null);
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["lots"] });
      qc.invalidateQueries({ queryKey: ["moves"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const levelRows = (levels ?? []) as any[];
  const lowCount = levelRows.filter((r) => r.low).length;
  const expiringCount = levelRows.reduce(
    (sum, r) => sum + (Number(r.expiring) > 0 ? 1 : 0),
    0,
  );
  const expiredCount = levelRows.reduce(
    (sum, r) => sum + (Number(r.expired) > 0 ? 1 : 0),
    0,
  );

  const failure = queryFailure([
    levelsQueryState,
    lotsQueryState,
    movesQueryState,
    adjLotsQueryState,
  ]);
  if (failure) return failure;
  return (
    <div className="space-y-4">
      <PageHeader description="คงเหลือแยกสาขา · รายล็อต (หมดอายุก่อนออกก่อน) · ประวัติการเคลื่อนไหว" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">
            รายการทั้งหมด
          </div>
          <div className="mt-2 text-2xl font-semibold leading-tight num">
            {fmt(levelRows.length)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">
            ต่ำกว่าจุดเติม
          </div>
          <div
            className={`mt-2 text-2xl font-semibold leading-tight num ${lowCount > 0 ? "text-destructive" : ""}`}
          >
            {fmt(lowCount)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">
            มีล็อตใกล้หมดอายุ
          </div>
          <div
            className={`mt-2 text-2xl font-semibold leading-tight num ${expiringCount > 0 ? "text-warning" : ""}`}
          >
            {fmt(expiringCount)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">
            มีล็อตหมดอายุ
          </div>
          <div
            className={`mt-2 text-2xl font-semibold leading-tight num ${expiredCount > 0 ? "text-destructive" : ""}`}
          >
            {fmt(expiredCount)}
          </div>
        </Card>
      </div>
      <Tabs defaultValue="levels">
        <TabsList>
          <TabsTrigger value="levels">ระดับสต๊อก</TabsTrigger>
          <TabsTrigger value="lots">รายล็อต</TabsTrigger>
          <TabsTrigger value="moves">ประวัติ</TabsTrigger>
        </TabsList>
        <TabsContent value="levels">
          <Card>
            <div className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-3.5">
              <div className="text-sm font-medium">ระดับสต๊อกปัจจุบัน</div>
              <SearchInput
                value={sLevels.q}
                onChange={sLevels.setQ}
                placeholder="ค้นหาสาขา/รายการ…"
                className="w-52"
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>สาขา</TableHead>
                  <TableHead>รายการ</TableHead>
                  <TableHead className="text-right">คงเหลือ</TableHead>
                  <TableHead className="text-right">จุดเติม (min)</TableHead>
                  <TableHead>หมดอายุใกล้สุด</TableHead>
                  {canAdjust && <TableHead className="text-right" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pgLevels.slice.map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-muted-foreground">
                      {r.outlet}
                    </TableCell>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell
                      className={`text-right num ${r.low ? "text-destructive font-semibold" : ""}`}
                    >
                      {fmt(r.qty, 2)} {r.unit}
                      <div className="text-xs text-muted-foreground">
                        พร้อมขาย {fmt(r.available, 2)} · ใกล้หมดอายุ{" "}
                        {fmt(r.expiring, 2)}
                      </div>
                      {r.expired > 0 && (
                        <div className="text-xs text-destructive">
                          หมดอายุ {fmt(r.expired, 2)}
                        </div>
                      )}
                      {r.mismatch && (
                        <Badge variant="destructive">ยอดรวมไม่ตรงกับล็อต</Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right num text-muted-foreground">
                      {r.reorder ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.expiryDate ?? "—"}
                    </TableCell>
                    {canAdjust && (
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setAdj(r);
                            setForm({
                              lotId: "",
                              mode: "set",
                              value: 0,
                              reason: "",
                            });
                          }}
                        >
                          ปรับ
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
                {!isLoading && (levels ?? []).length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={canAdjust ? 6 : 5}
                      className="text-center text-muted-foreground py-8"
                    >
                      ไม่มีข้อมูล
                    </TableCell>
                  </TableRow>
                )}
                {!isLoading &&
                  (levels ?? []).length > 0 &&
                  sLevels.rows.length === 0 && (
                    <TableRow>
                      <TableCell
                        colSpan={canAdjust ? 6 : 5}
                        className="text-center text-muted-foreground py-8"
                      >
                        ไม่พบข้อมูลที่ตรงกับคำว่า “{sLevels.q}”
                      </TableCell>
                    </TableRow>
                  )}
              </TableBody>
            </Table>
            <Pager
              page={pgLevels.page}
              pages={pgLevels.pages}
              total={pgLevels.total}
              onPage={pgLevels.setPage}
            />
          </Card>
        </TabsContent>
        <TabsContent value="lots">
          <Card>
            <div className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-3.5">
              <div className="text-sm font-medium">
                ล็อตสินค้า (เรียงหมดอายุเก่าสุดก่อน)
              </div>
              <SearchInput
                value={sLots.q}
                onChange={sLots.setQ}
                placeholder="ค้นหารายการ/ล็อต…"
                className="w-52"
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>สาขา</TableHead>
                  <TableHead>รายการ</TableHead>
                  <TableHead>เลขล็อต</TableHead>
                  <TableHead>หมดอายุ</TableHead>
                  <TableHead className="text-right">อายุคงเหลือ</TableHead>
                  <TableHead className="text-right">คงเหลือ</TableHead>
                  {showCost && (
                    <TableHead className="text-right">ทุน/หน่วย</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pgLots.slice.map((l: any) => (
                  <TableRow key={l.id}>
                    <TableCell className="text-muted-foreground">
                      {l.outlet}
                    </TableCell>
                    <TableCell className="font-medium">{l.name}</TableCell>
                    <TableCell className="font-mono text-xs">
                      {l.lotCode} {l.pickFirst && <Badge>หยิบก่อน</Badge>}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {l.expiryDate}
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge
                        variant={
                          l.expired || l.daysLeft < 3
                            ? "destructive"
                            : l.daysLeft <= 5
                              ? "warning"
                              : "muted"
                        }
                      >
                        {l.expired ? "หมดอายุแล้ว" : `${l.daysLeft} วัน`}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right num">
                      {fmt(l.qty, 0)}
                    </TableCell>
                    {showCost && (
                      <TableCell className="text-right num text-muted-foreground">
                        {fmt(l.unitCost, 2)}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
                {(lots ?? []).length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center text-muted-foreground py-8"
                    >
                      ไม่มีล็อต
                    </TableCell>
                  </TableRow>
                )}
                {(lots ?? []).length > 0 && sLots.rows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="text-center text-muted-foreground py-8"
                    >
                      ไม่พบข้อมูลที่ตรงกับคำว่า “{sLots.q}”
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
            />
          </Card>
        </TabsContent>
        <TabsContent value="moves">
          <Card>
            <div className="flex items-center justify-between gap-3 border-b border-border/50 px-5 py-3.5">
              <div className="text-sm font-medium">
                ประวัติการเคลื่อนไหวสต๊อก
              </div>
              <SearchInput
                value={sMoves.q}
                onChange={sMoves.setQ}
                placeholder="ค้นหาสาขา/รายการ/เอกสาร…"
                className="w-56"
              />
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>เวลา</TableHead>
                  <TableHead>สาขา</TableHead>
                  <TableHead>รายการ</TableHead>
                  <TableHead>ล็อต</TableHead>
                  <TableHead>ประเภท</TableHead>
                  <TableHead className="text-right">จำนวน</TableHead>
                  <TableHead>อ้างอิงเอกสาร</TableHead>
                  <TableHead>ผู้ทำ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pgMoves.slice.map((m: any) => (
                  <TableRow key={m.id}>
                    <TableCell className="text-muted-foreground text-xs">
                      {dt(m.createdAt)}
                    </TableCell>
                    <TableCell>{m.outlet}</TableCell>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {m.lotCode ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={MV[m.type]?.v}>{MV[m.type]?.t}</Badge>
                    </TableCell>
                    <TableCell className="text-right num">
                      {fmt(m.qty, 2)}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs font-mono">
                      {m.refId ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {m.user}
                    </TableCell>
                  </TableRow>
                ))}
                {(moves ?? []).length > 0 && sMoves.rows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={8}
                      className="text-center text-muted-foreground py-8"
                    >
                      ไม่พบข้อมูลที่ตรงกับคำว่า “{sMoves.q}”
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Pager
              page={pgMoves.page}
              pages={pgMoves.pages}
              total={pgMoves.total}
              onPage={pgMoves.setPage}
            />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!adj} onOpenChange={(o) => !o && setAdj(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ตรวจนับและปรับสต๊อก · {adj?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">ล็อตที่ปรับ</label>
              <Select
                value={form.lotId}
                onValueChange={(v) => {
                  const l = (adjLots ?? []).find((x: any) => x.id === v);
                  setForm({
                    ...form,
                    lotId: v,
                    value: form.mode === "set" ? (l?.qty ?? 0) : form.value,
                  });
                }}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="เลือกล็อต" />
                </SelectTrigger>
                <SelectContent>
                  {(adjLots ?? []).map((l: any) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.lotCode} · หมดอายุ {l.expiryDate} · เหลือ {fmt(l.qty, 0)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">วิธี</label>
              <Select
                value={form.mode}
                onValueChange={(v) => setForm({ ...form, mode: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="set">ตรวจนับและตั้งจำนวนจริง</SelectItem>
                  <SelectItem value="delta">เพิ่ม/ลด</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">จำนวน</label>
              <Input
                type="number"
                className="mt-1"
                value={form.value}
                onChange={(e) =>
                  setForm({ ...form, value: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className="text-sm font-medium">เหตุผล</label>
              <Input
                className="mt-1"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAdj(null)}>
              ยกเลิก
            </Button>
            <Button
              onClick={() => save.mutate()}
              disabled={save.isPending || !form.reason.trim() || !form.lotId}
            >
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
