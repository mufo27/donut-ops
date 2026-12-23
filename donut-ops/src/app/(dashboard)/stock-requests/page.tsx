"use client";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Fragment, useState } from "react";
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
  ClipboardList,
  ChevronRight,
  ChevronDown,
  CheckCheck,
  XCircle,
  Trash2,
  Truck,
  CalendarClock,
  Boxes,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { hasPerm } from "@/lib/rbac";
import { dt, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { useSession } from "next-auth/react";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";
import { SearchInput, useSearch } from "@/components/Search";

const ST: Record<string, { v: any; t: string }> = {
  PENDING: { v: "warning", t: "รอดำเนินการ" },
  CONVERTED: { v: "success", t: "อนุมัติเป็นใบส่งแล้ว" },
  REJECTED: { v: "destructive", t: "ปฏิเสธ" },
  CANCELLED: { v: "muted", t: "ยกเลิก" },
};

export default function StockRequestsPage() {
  const outlet = useOutlet();
  const doc = useSearchParams().get("doc");
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const role = (session?.user as any)?.roleName as string;
  const { data: destinations } = useQuery({
    queryKey: ["request-destinations"],
    queryFn: () => api("/outlets/dispatchable"),
    enabled: role === "STORE_MANAGER" || role === "HQ_ADMIN",
  });
  const canCreate =
    hasPerm(perms, "stockrequest.write") &&
    !!destinations?.some(
      (d: { id: string; hubId: string | null }) => d.id === outlet && d.hubId,
    );
  const isHub = hasPerm(perms, "stockrequest.review");

  const [tab, setTab] = useState<"PENDING" | "ALL">(doc ? "ALL" : "PENDING");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ items: [] });
  const [approve, setApprove] = useState<any>(null); // ใบที่กำลังอนุมัติ
  const [approveItems, setApproveItems] = useState<any[]>([]);

  const { data: list } = useQuery({
    queryKey: ["stock-requests", outlet],
    queryFn: () => api(`/stock-requests${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: products } = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
  });
  const { data: hubStock } = useQuery({
    queryKey: ["hub-stock"],
    queryFn: () => api("/stock"),
    enabled: isHub,
  });
  // key = outletId:productId — กันสต๊อกคนละสาขาปนกัน (admin เห็นหลาย outlet)
  const stockByKey: Record<string, number> = {};
  (hubStock ?? []).forEach((s: any) => {
    if (s.productId) stockByKey[`${s.outletId}:${s.productId}`] = s.qty;
  });

  const colCount = 8 + (isHub || canCreate ? 1 : 0);
  const rows = (list ?? []) as any[];
  const shown =
    tab === "PENDING" ? rows.filter((r) => r.status === "PENDING") : rows;
  const pendingCount = rows.filter((r) => r.status === "PENDING").length;
  const search = useSearch(doc ? rows.filter((r) => r.code === doc) : shown);
  const pg = usePagination(search.rows, 10, search.q);

  const create = useMutation({
    mutationFn: () =>
      api("/stock-requests", {
        method: "POST",
        body: JSON.stringify({
          outletId: outlet ?? undefined,
          needByDate: form.needByDate || undefined,
          items: form.items.filter((i: any) => i.productId && i.qty > 0),
        }),
      }),
    onSuccess: () => {
      toast.success("ส่งใบสั่งสินค้าถึงศูนย์กระจายสินค้าแล้ว", {
        description: "รอศูนย์อนุมัติเป็นใบส่งสินค้า",
      });
      setOpen(false);
      setForm({ items: [] });
      qc.invalidateQueries({ queryKey: ["stock-requests"] });
    },
    onError: (e: any) => toast.error(e.message),
  });
  const act = useMutation({
    mutationFn: ({ id, action, body }: any) =>
      action === "cancel"
        ? api(`/stock-requests/${id}`, { method: "PATCH", body: "{}" })
        : api(`/stock-requests/${id}/${action}`, {
            method: "POST",
            body: body ?? "{}",
          }),
    onSuccess: (r: any, v) => {
      if (v.action === "convert") {
        toast.success(
          "อนุมัติแล้ว — สร้างใบส่งสินค้า " +
            (r?.dispatchCode ?? "") +
            " · ไปที่เมนู “ส่งสินค้า” เพื่อส่งต่อ",
        );
        setApprove(null);
      } else if (v.action === "reject") toast.success("ปฏิเสธคำขอแล้ว");
      else toast.success("ยกเลิกแล้ว");
      qc.invalidateQueries({ queryKey: ["stock-requests"] });
      qc.invalidateQueries({ queryKey: ["dispatch"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const openApprove = (r: any) => {
    setApprove(r);
    setApproveItems(
      r.items.map((i: any) => ({
        productId: i.productId,
        name: i.name,
        qty: i.qty,
        qtyApproved: i.qty,
      })),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          {doc && (
            <a className="text-primary underline" href="/stock-requests">
              ดูทั้งหมด
            </a>
          )}
          <p className="text-sm text-muted-foreground mt-1">
            {isHub
              ? "สาขาสั่งสินค้าเข้ามา → คุณอนุมัติเป็นใบส่งสินค้า → ส่ง → สาขาตรวจรับ"
              : canCreate
                ? "เลือกสินค้าที่ร้านต้องการ → ส่งไปศูนย์กระจายสินค้า → ศูนย์อนุมัติแล้วส่งมา → กดตรวจรับ"
                : "ติดตามใบสั่งสินค้าสาขาในโซน — ศูนย์กระจายสินค้าเป็นผู้อนุมัติและจัดส่ง"}
          </p>
        </div>
        {canCreate && (
          <Button
            onClick={() => {
              setForm({ items: [{ productId: "", qty: 0 }] });
              setOpen(true);
            }}
          >
            <Plus /> สั่งสินค้าเข้าร้าน
          </Button>
        )}
      </div>

      {/* flow hint */}
      <div className="flex items-center gap-2 text-xs text-muted-foreground flex-wrap rounded-lg border bg-muted/30 px-3 py-2">
        <span className="inline-flex items-center gap-1.5">
          <ClipboardList className="h-3.5 w-3.5" /> สาขาสร้างใบสั่ง
        </span>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="inline-flex items-center gap-1.5">
          <CheckCheck className="h-3.5 w-3.5" /> ศูนย์อนุมัติเป็นใบส่ง
        </span>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="inline-flex items-center gap-1.5">
          <Truck className="h-3.5 w-3.5" /> ส่งสินค้า
        </span>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="inline-flex items-center gap-1.5">
          <Boxes className="h-3.5 w-3.5" /> ตรวจรับ
        </span>
      </div>

      {/* tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant={tab === "PENDING" ? "default" : "ghost"}
            onClick={() => setTab("PENDING")}
          >
            รอดำเนินการ{" "}
            {pendingCount > 0 && (
              <Badge variant="secondary" className="ml-1.5">
                {pendingCount}
              </Badge>
            )}
          </Button>
          <Button
            size="sm"
            variant={tab === "ALL" ? "default" : "ghost"}
            onClick={() => setTab("ALL")}
          >
            ทั้งหมด
          </Button>
        </div>
        {rows.length > 0 && (
          <SearchInput
            value={search.q}
            onChange={search.setQ}
            placeholder="ค้นหาเลขที่ / สาขา / ผู้สั่ง…"
            className="w-60"
          />
        )}
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8"></TableHead>
              <TableHead>เลขที่</TableHead>
              <TableHead>สาขาที่สั่ง</TableHead>
              <TableHead>ผู้สั่ง</TableHead>
              <TableHead className="text-right">จำนวนรวม</TableHead>
              <TableHead>ต้องการรับ</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead>สร้างเมื่อ</TableHead>
              {isHub && <TableHead className="text-right">จัดการ</TableHead>}
              {!isHub && canCreate && (
                <TableHead className="text-right">จัดการ</TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((r: any) => {
              const isOpen = expanded === r.id;
              return (
                <Fragment key={r.id}>
                  <TableRow
                    className="cursor-pointer"
                    onClick={() => setExpanded(isOpen ? null : r.id)}
                  >
                    <TableCell>
                      <ChevronRight
                        className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{r.code}</TableCell>
                    <TableCell>{r.outlet}</TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {r.createdBy ?? "—"}
                    </TableCell>
                    <TableCell className="text-right num">
                      {fmt(r.qty)} ชิ้น
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {r.needByDate ? (
                        <span className="inline-flex items-center gap-1">
                          <CalendarClock className="h-3.5 w-3.5" />
                          {dt(r.needByDate)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={ST[r.status]?.v}>{ST[r.status]?.t}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {dt(r.createdAt)}
                    </TableCell>
                    <TableCell
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {r.status === "PENDING" && isHub && (
                        <div className="inline-flex gap-1">
                          <Button size="sm" onClick={() => openApprove(r)}>
                            <CheckCheck /> อนุมัติเป็นใบส่ง
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              const ok = await confirm({
                                title: "ปฏิเสธคำขอนี้?",
                                description: `ใบสั่งสินค้า ${r.code} จะถูกปฏิเสธและแจ้งกลับสาขา`,
                                confirmText: "ปฏิเสธ",
                                destructive: true,
                              });
                              if (ok)
                                act.mutate({ id: r.id, action: "reject" });
                            }}
                          >
                            <XCircle /> ปฏิเสธ
                          </Button>
                        </div>
                      )}
                      {r.status === "PENDING" && !isHub && canCreate && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            const ok = await confirm({
                              title: "ยกเลิกใบสั่งสินค้านี้?",
                              description: `ใบสั่งสินค้า ${r.code} จะถูกยกเลิกและส่งไปศูนย์ไม่ได้แล้ว`,
                              confirmText: "ยกเลิกใบสั่ง",
                              destructive: true,
                            });
                            if (ok) act.mutate({ id: r.id, action: "cancel" });
                          }}
                        >
                          <Trash2 className="h-4 w-4" /> ยกเลิก
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                  {isOpen && (
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableCell colSpan={colCount} className="py-3">
                        <div className="px-2 space-y-2">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-2">
                            รายการที่สั่ง · ถึง {r.hub}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {r.items.map((i: any) => (
                              <div
                                key={i.productId}
                                className="rounded-md border bg-card px-3 py-1.5 text-sm"
                              >
                                <span className="font-medium">{i.name}</span>
                                <span className="text-muted-foreground">
                                  {" "}
                                  × {fmt(i.qty)}
                                </span>
                                {i.qtyApproved != null && (
                                  <span className="text-success">
                                    {" "}
                                    → ส่ง {fmt(i.qtyApproved)}
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
                            <span>
                              ผู้สั่ง:{" "}
                              <b className="text-foreground">
                                {r.createdBy ?? "—"}
                              </b>{" "}
                              · {dt(r.createdAt)}
                            </span>
                            {r.handledBy && (
                              <span>
                                {r.status === "REJECTED" ? "ผู้ปฏิเสธ" : "ผู้อนุมัติ"}:{" "}
                                <b className="text-foreground">{r.handledBy}</b>
                                {r.handledAt && ` · ${dt(r.handledAt)}`}
                              </span>
                            )}
                            {r.dispatchCode && (
                              <span>
                                ใบส่งสินค้า:{" "}
                                <b className="text-foreground">
                                  {r.dispatchCode}
                                </b>{" "}
                                (ไปกดส่งที่เมนู “ส่งสินค้า”)
                              </span>
                            )}
                            {r.note && <span>หมายเหตุ: {r.note}</span>}
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              );
            })}
            {shown.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={colCount}
                  className="text-center text-muted-foreground py-10"
                >
                  <ClipboardList className="mx-auto mb-2 h-6 w-6 opacity-40" />
                  {tab === "PENDING"
                    ? "ไม่มีใบสั่งสินค้ารอดำเนินการ"
                    : "ยังไม่มีใบสั่งสินค้า"}
                </TableCell>
              </TableRow>
            )}
            {shown.length > 0 && search.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={colCount}
                  className="text-center text-muted-foreground py-10"
                >
                  ไม่พบใบสั่งสินค้าที่ตรงกับคำว่า “{search.q}”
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

      {/* สร้างใบสั่งสินค้า */}
      <Dialog open={open && canCreate} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>สั่งสินค้าเข้าร้าน</DialogTitle>
            <DialogDescription>
              เลือกสินค้าและจำนวนที่ต้องการ ระบบส่งไปที่ศูนย์กระจายสินค้าที่สาขาสังกัด
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium">รายการสินค้า</label>
            {form.items.map((it: any, i: number) => (
              <div key={i} className="flex gap-2">
                <Select
                  value={it.productId}
                  onValueChange={(v) => {
                    const n = [...form.items];
                    n[i].productId = v;
                    setForm({ ...form, items: n });
                  }}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="สินค้า" />
                  </SelectTrigger>
                  <SelectContent>
                    {(products ?? []).map((p: any) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  className="w-24"
                  placeholder="จำนวน"
                  value={it.qty || ""}
                  onChange={(e) => {
                    const n = [...form.items];
                    n[i].qty = Number(e.target.value);
                    setForm({ ...form, items: n });
                  }}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() =>
                    setForm({
                      ...form,
                      items: form.items.filter((_: any, x: number) => x !== i),
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setForm({
                  ...form,
                  items: [...form.items, { productId: "", qty: 0 }],
                })
              }
            >
              <Plus /> เพิ่มรายการ
            </Button>
            <div className="pt-2">
              <label className="text-sm font-medium">
                ต้องการรับภายใน (ไม่บังคับ)
              </label>
              <Input
                type="date"
                className="mt-1.5 w-48"
                value={form.needByDate ?? ""}
                onChange={(e) =>
                  setForm({ ...form, needByDate: e.target.value })
                }
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>
              ส่งใบสั่งสินค้า
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* อนุมัติเป็นใบส่ง (ศูนย์กระจายสินค้า) */}
      <Dialog open={!!approve} onOpenChange={(o) => !o && setApprove(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>อนุมัติใบสั่งสินค้า {approve?.code}</DialogTitle>
            <DialogDescription>
              ตรวจ/ปรับจำนวนที่จะส่ง แล้วระบบจะสร้างใบส่งสินค้า (ร่าง) ให้ — จากนั้นไปกด
              “ส่งสินค้า” ต่อ
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_auto_auto] gap-2 text-xs text-muted-foreground px-1">
              <span>สินค้า</span>
              <span className="text-right">คงเหลือที่ศูนย์</span>
              <span className="text-right w-24">จำนวนที่จะส่ง</span>
            </div>
            {approveItems.map((it, i) => {
              const stock = stockByKey[`${approve?.hubId}:${it.productId}`];
              const short = stock != null && it.qtyApproved > stock;
              return (
                <div
                  key={it.productId}
                  className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b last:border-0 py-1.5"
                >
                  <span className="text-sm font-medium">
                    {it.name}
                    <span className="text-muted-foreground font-normal">
                      {" "}
                      · ขอ {fmt(it.qty)}
                    </span>
                  </span>
                  <span
                    className={`text-sm num text-right ${short ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {stock != null ? fmt(stock) : "—"}
                  </span>
                  <Input
                    type="number"
                    className="w-24 text-right"
                    value={it.qtyApproved}
                    onChange={(e) => {
                      const n = [...approveItems];
                      n[i].qtyApproved = Number(e.target.value);
                      setApproveItems(n);
                    }}
                  />
                </div>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setApprove(null)}>
              ยกเลิก
            </Button>
            <Button
              onClick={() =>
                act.mutate({
                  id: approve.id,
                  action: "convert",
                  body: JSON.stringify({
                    items: approveItems.map((i) => ({
                      productId: i.productId,
                      qtyApproved: Number(i.qtyApproved),
                    })),
                  }),
                })
              }
              disabled={act.isPending}
            >
              <Truck /> สร้างใบส่งสินค้า
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
