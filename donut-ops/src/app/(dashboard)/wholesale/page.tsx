"use client";
import { PageHeader } from "@/components/PageHeader";
import { Fragment, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Plus, Trash2, ChevronRight, CircleDot } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { hasPerm } from "@/lib/rbac";
import { bath, dt, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { SearchInput, useSearch } from "@/components/Search";

export default function WholesalePage() {
  const outlet = useOutlet();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite = hasPerm(perms, "wholesale.write");
  const [customerId, setCustomerId] = useState("");
  const [items, setItems] = useState<any[]>([{ productId: "", qty: 1 }]);
  const [expanded, setExpanded] = useState<string | null>(null);

  const { data: customers } = useQuery({
    queryKey: ["customers"],
    queryFn: () => api("/customers"),
    enabled: canWrite,
  });
  const { data: products } = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
    enabled: canWrite,
  });
  const { data: orders } = useQuery({
    queryKey: ["sales-ws", outlet],
    queryFn: () =>
      api(`/sales?orderType=WHOLESALE${outlet ? `&outletId=${outlet}` : ""}`),
  });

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
    <Card className={canWrite ? "lg:col-span-7" : ""}>
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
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
            <TableHead className="w-8"></TableHead>
            <TableHead>เลขที่</TableHead>
            <TableHead>ลูกค้า</TableHead>
            <TableHead>สาขา</TableHead>
            <TableHead>ผู้ขาย</TableHead>
            <TableHead className="text-right">มูลค่า</TableHead>
            <TableHead>วันที่</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pg.slice.map((o: any) => {
            const isOpen = expanded === o.id;
            return (
              <Fragment key={o.id}>
                <TableRow
                  className="cursor-pointer"
                  onClick={() => setExpanded(isOpen ? null : o.id)}
                >
                  <TableCell>
                    <ChevronRight
                      className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`}
                    />
                  </TableCell>
                  <TableCell className="font-medium">{o.code}</TableCell>
                  <TableCell>{o.customer ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {o.outlet}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {o.cashier ?? "—"}
                  </TableCell>
                  <TableCell className="text-right num">
                    {bath(o.total)}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {dt(o.createdAt)}
                  </TableCell>
                </TableRow>
                {isOpen && (
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableCell colSpan={7} className="py-3">
                      <div className="px-2 space-y-2">
                        <div className="flex flex-wrap gap-2">
                          {(o.itemDetail ?? []).map((i: any, x: number) => (
                            <div
                              key={x}
                              className="rounded-md border bg-card px-3 py-1.5 text-sm"
                            >
                              <span className="font-medium">{i.name}</span>
                              <span className="text-muted-foreground">
                                {" "}
                                × {fmt(i.qty)} @ {bath(i.unitPrice)}
                              </span>
                            </div>
                          ))}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          ชำระ: {o.paymentMethod} · สถานะ: {o.status}
                          {o.discount > 0 && ` · ส่วนลด ${bath(o.discount)}`}
                        </p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </Fragment>
            );
          })}
          {rows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={7}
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
                colSpan={7}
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
    </Card>
  );

  if (!canWrite)
    return (
      <div className="space-y-5">
        <PageHeader />
        {listCard}
      </div>
    );

  return (
    <div className="grid lg:grid-cols-12 gap-4">
      <Card className="lg:col-span-5 self-start">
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
