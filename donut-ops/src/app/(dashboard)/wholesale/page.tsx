"use client";
import { queryFailure } from "@/components/QueryStatus";
import { PageHeader } from "@/components/PageHeader";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Trash2,
  CircleDot,
  CalendarClock,
  CreditCard,
  User,
  Store,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet, useViewScope } from "@/hooks/useOutlet";
import { scopeParams } from "@/lib/outletStore";
import { hasPerm } from "@/lib/rbac";
import { bath, dt, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { SearchInput, useSearch } from "@/components/Search";

const PAY_LABEL: Record<string, string> = {
  CASH: "เงินสด",
  TRANSFER: "โอนเงิน",
  CARD: "บัตร",
};
const SALE_ST: Record<string, { v: any; t: string }> = {
  PAID: { v: "success", t: "ชำระแล้ว" },
  VOIDED: { v: "destructive", t: "ยกเลิก" },
};

export default function WholesalePage() {
  const outlet = useOutlet();
  const viewScope = useViewScope();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite = hasPerm(perms, "wholesale.write");
  const [customerId, setCustomerId] = useState("");
  const [items, setItems] = useState<any[]>([{ productId: "", qty: 1 }]);
  const [detail, setDetail] = useState<any>(null);

  const customersQueryState = useQuery({
    queryKey: ["customers"],
    queryFn: () => api("/customers"),
    enabled: canWrite,
  });
  const { data: customers } = customersQueryState;
  const productsQueryState = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
    enabled: canWrite,
  });
  const { data: products } = productsQueryState;
  const wsParams = scopeParams(viewScope);
  wsParams.set("orderType", "WHOLESALE");
  const wsQs = wsParams.toString();
  const ordersQueryState = useQuery({
    queryKey: ["sales-ws", wsQs],
    queryFn: () => api(`/sales?${wsQs}`),
  });
  const { data: orders } = ordersQueryState;

  const rows = (orders ?? []) as any[];
  const search = useSearch(rows);
  const pg = usePagination(search.rows, 10, search.q);

  const create = useMutation({
    mutationFn: () =>
      api("/sales", {
        method: "POST",
        body: JSON.stringify({
          outletId: outlet,
          orderType: "WHOLESALE",
          customerId,
          paymentMethod: "TRANSFER",
          items: items.filter((i) => i.productId && i.qty > 0),
        }),
      }),
    onSuccess: (r: any) => {
      toast.success(`สร้างใบสั่งส่ง ${r.code} · ${bath(r.total)}`);
      setItems([{ productId: "", qty: 1 }]);
      qc.invalidateQueries({ queryKey: ["sales-ws"] });
      qc.invalidateQueries({ queryKey: ["stock"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const total = items.reduce((s, i) => {
    const p = (products ?? []).find((x: any) => x.id === i.productId);
    return s + (p ? Number(p.wholesalePrice) * i.qty : 0);
  }, 0);

  const listCard = (
    <Card className={canWrite ? "xl:col-span-7" : ""}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
        <div className="font-semibold text-sm">
          ใบสั่งขายส่ง {canWrite ? "ล่าสุด" : "(อ่านอย่างเดียว — มุมลูกหนี้/รายได้)"}
        </div>
        {rows.length > 0 && (
          <SearchInput
            value={search.q}
            onChange={search.setQ}
            placeholder="ค้นหาเลขที่/ลูกค้า/สาขา…"
            className="w-56"
          />
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="whitespace-nowrap">เลขที่</TableHead>
            <TableHead>ลูกค้า</TableHead>
            <TableHead className="whitespace-nowrap">สาขา</TableHead>
            <TableHead className="whitespace-nowrap">ผู้ขาย</TableHead>
            <TableHead className="text-right whitespace-nowrap">มูลค่า</TableHead>
            <TableHead className="whitespace-nowrap">วันที่</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pg.slice.map((o: any) => (
            <TableRow
              key={o.id}
              tabIndex={0}
              className="cursor-pointer transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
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
              <TableCell className="font-medium">{o.customer ?? "—"}</TableCell>
              <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                {o.outlet}
              </TableCell>
              <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                {o.cashier ?? "—"}
              </TableCell>
              <TableCell className="text-right num font-medium whitespace-nowrap">
                {bath(o.total)}
              </TableCell>
              <TableCell className="text-muted-foreground text-xs num whitespace-nowrap">
                {dt(o.createdAt)}
              </TableCell>
            </TableRow>
          ))}
          {rows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={6}
                className="text-center text-muted-foreground py-10"
              >
                <CircleDot className="mx-auto mb-2 h-6 w-6 opacity-40" />
                ยังไม่มีใบสั่งขายส่ง
              </TableCell>
            </TableRow>
          )}
          {rows.length > 0 && search.rows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={6}
                className="text-center text-muted-foreground py-10"
              >
                ไม่พบข้อมูลที่ตรงกับคำว่า “{search.q}”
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
        unit="ใบ"
      />
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {detail && (
            <>
              <DialogHeader className="pr-8">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <DialogTitle className="num text-xl">
                    {detail.code}
                  </DialogTitle>
                  <Badge variant={SALE_ST[detail.status]?.v ?? "muted"}>
                    {SALE_ST[detail.status]?.t ?? detail.status}
                  </Badge>
                </div>
                <DialogDescription className="pt-0.5">
                  ลูกค้า:{" "}
                  <span className="font-medium text-foreground">
                    {detail.customer ?? "—"}
                  </span>
                </DialogDescription>
              </DialogHeader>

              {/* ข้อมูลหลัก */}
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

              {/* รายการสินค้า */}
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
                      {[...(detail.itemDetail ?? [])]
                        .sort((a: any, b: any) =>
                          String(a.name ?? "").localeCompare(
                            String(b.name ?? ""),
                            "th",
                          ),
                        )
                        .map((i: any, x: number) => (
                          <TableRow key={x}>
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

              {/* สรุปยอดเงิน */}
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
    </Card>
  );

  if (!canWrite)
    return (
      <div className="space-y-5">
        <PageHeader />
        {listCard}
      </div>
    );

  const failure = queryFailure([
    customersQueryState,
    productsQueryState,
    ordersQueryState,
  ]);
  if (failure) return failure;
  return (
    <div className="grid xl:grid-cols-12 gap-4">
      <Card className="xl:col-span-5 self-start">
        <div className="border-b px-5 py-3.5 font-semibold text-sm">
          <PageHeader />
        </div>
        <CardContent className="p-4 space-y-4">
          <div>
            <label className="text-sm font-medium">ลูกค้า / ตัวแทน</label>
            <Select value={customerId} onValueChange={setCustomerId}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="เลือกลูกค้า" />
              </SelectTrigger>
              <SelectContent>
                {(customers ?? []).map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name} · {c.type}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <label className="text-sm font-medium">รายการ (ราคาส่ง)</label>
            {items.map((it, i) => (
              <div key={i} className="flex gap-2">
                <Select
                  value={it.productId}
                  onValueChange={(v) => {
                    const n = [...items];
                    n[i].productId = v;
                    setItems(n);
                  }}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="สินค้า" />
                  </SelectTrigger>
                  <SelectContent>
                    {(products ?? []).map((p: any) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name} ({bath(Number(p.wholesalePrice))})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  className="w-24"
                  value={it.qty}
                  onChange={(e) => {
                    const n = [...items];
                    n[i].qty = Number(e.target.value);
                    setItems(n);
                  }}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setItems(items.filter((_, x) => x !== i))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() => setItems([...items, { productId: "", qty: 1 }])}
            >
              <Plus /> เพิ่มรายการ
            </Button>
          </div>
          <div className="flex justify-between border-t pt-3 font-semibold">
            <span>รวม</span>
            <span className="num text-lg">{bath(total)}</span>
          </div>
          <Button
            className="w-full"
            disabled={
              !customerId ||
              items.every((i) => !i.productId) ||
              create.isPending
            }
            onClick={() => create.mutate()}
          >
            บันทึกใบสั่งส่ง
          </Button>
        </CardContent>
      </Card>
      {listCard}
    </div>
  );
}
