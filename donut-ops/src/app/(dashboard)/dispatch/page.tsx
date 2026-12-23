"use client";
import { useSearchParams } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { Fragment, useState } from "react";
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
  Truck,
  PackageCheck,
  Trash2,
  ClipboardList,
  ChevronRight,
  User,
  AlertTriangle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { hasPerm } from "@/lib/rbac";
import { useOutlet } from "@/hooks/useOutlet";
import { dt, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";
import { SearchInput, useSearch } from "@/components/Search";

const ST: Record<string, { v: any; t: string }> = {
  DRAFT: { v: "muted", t: "ร่าง" },
  DISPATCHED: { v: "warning", t: "ส่งแล้ว · รอรับ" },
  RECEIVED: { v: "success", t: "รับแล้ว" },
  CANCELLED: { v: "destructive", t: "ยกเลิก" },
};
const TABS = [
  { key: "ALL", label: "ทั้งหมด" },
  { key: "DRAFT", label: "ร่าง" },
  { key: "DISPATCHED", label: "ส่งแล้ว · รอรับ" },
  { key: "RECEIVED", label: "รับแล้ว" },
];

export default function DispatchPage() {
  const router = useRouter();
  const outlet = useOutlet();
  const doc = useSearchParams().get("doc");
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const scope = (session?.user as any)?.scopeOutlets as string[] | null;

  const canDispatch = hasPerm(perms, "dispatch.write");
  const canReceive = hasPerm(perms, "dispatch.receive");
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [tab, setTab] = useState(doc ? "DISPATCHED" : "ALL");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ items: [] });
  const [recv, setRecv] = useState<any>(null); // DO ที่กำลังตรวจรับ
  const [recvItems, setRecvItems] = useState<any[]>([]);

  const { data: list } = useQuery({
    queryKey: ["dispatch", outlet],
    queryFn: () => api(`/dispatch${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: hubs } = useQuery({
    queryKey: ["hubs"],
    queryFn: () => api("/outlets/hubs"),
    enabled: canDispatch,
  });
  const { data: outlets } = useQuery({
    queryKey: ["outlets-dispatchable"],
    queryFn: () => api("/outlets/dispatchable"),
    enabled: canDispatch || hasPerm(perms, "stockrequest.write"),
  });
  const { data: products } = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
    enabled: canDispatch,
  });
  // lot ที่ DC ต้นทาง — ใช้พรีวิวว่าระบบจะหยิบ lot ไหนบ้าง (FEFO)
  const { data: dcLots } = useQuery({
    queryKey: ["dc-lots", form.fromHubId],
    queryFn: () => api(`/stock/lots?outletId=${form.fromHubId}`),
    enabled: open && !!form.fromHubId,
  });

  // พรีวิว FEFO ต่อแถว: หักจำนวนที่แถวก่อนหน้า (สินค้าเดียวกัน) ใช้ไปแล้วด้วย
  const fefoPreview = (idx: number) => {
    const it = form.items[idx];
    if (!it?.productId || !(it.qty > 0) || !dcLots) return null;
    const today = new Date().toISOString().slice(0, 10);
    const lots = ((dcLots ?? []) as any[])
      .filter(
        (l) =>
          l.productId === it.productId && l.qty > 0 && l.expiryDate > today,
      )
      .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
    const used: Record<string, number> = {};
    for (let j = 0; j < idx; j++) {
      const p = form.items[j];
      if (p.productId === it.productId && p.qty > 0) {
        let rem = p.qty;
        for (const l of lots) {
          const take = Math.min(l.qty - (used[l.id] ?? 0), rem);
          if (take > 0) {
            used[l.id] = (used[l.id] ?? 0) + take;
            rem -= take;
          }
          if (rem <= 0) break;
        }
      }
    }
    let rem = it.qty;
    const picks: { lotCode: string; qty: number; expiryDate: string }[] = [];
    for (const l of lots) {
      const avail = l.qty - (used[l.id] ?? 0);
      const take = Math.min(avail, rem);
      if (take > 0) {
        picks.push({ lotCode: l.lotCode, qty: take, expiryDate: l.expiryDate });
        rem -= take;
      }
      if (rem <= 0) break;
    }
    return { picks, short: rem > 0.0001 };
  };

  const rows = (list ?? []) as any[];
  const shown = tab === "ALL" ? rows : rows.filter((r) => r.status === tab);
  const search = useSearch(doc ? rows.filter((r) => r.code === doc) : shown);
  const pg = usePagination(search.rows, 10, search.q);
  const count = (k: string) =>
    k === "ALL" ? rows.length : rows.filter((r) => r.status === k).length;

  const mayDispatch = (d: any) =>
    canDispatch && (scope === null || scope.includes(d.fromHubId));
  const canRequest =
    hasPerm(perms, "stockrequest.write") &&
    outlets?.some((d: any) => d.id === outlet && d.hubId);
  const mayReceive = (d: any) =>
    canReceive && (scope === null || scope.includes(d.toOutletId));

  const create = useMutation({
    mutationFn: () =>
      api("/dispatch", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          items: form.items.filter((i: any) => i.productId && i.qty > 0),
        }),
      }),
    onSuccess: () => {
      toast.success("สร้างใบส่งสินค้า (ร่าง) เรียบร้อยแล้ว", {
        description: "กด “ส่งสินค้า” เพื่อตัดสต๊อกและส่งให้สาขา",
      });
      setOpen(false);
      setForm({ items: [] });
      qc.invalidateQueries({ queryKey: ["dispatch"] });
    },
    onError: (e: any) => toast.error(e.message),
  });
  const dispatch = useMutation({
    mutationFn: (id: string) =>
      api(`/dispatch/${id}/dispatch`, { method: "PATCH", body: "{}" }),
    onSuccess: () => {
      toast.success("ส่งสินค้าแล้ว — ตัดสต๊อกศูนย์กระจายสินค้า");
      qc.invalidateQueries({ queryKey: ["dispatch"] });
      qc.invalidateQueries({ queryKey: ["stock"] });
    },
    onError: (e: any) => toast.error(e.message),
  });
  const receive = useMutation({
    mutationFn: () =>
      api(`/dispatch/${recv.id}/receive`, {
        method: "POST",
        body: JSON.stringify({
          items: recvItems.map((i) => ({
            productId: i.productId,
            qtyReceived: Number(i.qtyReceived),
          })),
        }),
      }),
    onSuccess: (r: any) => {
      const v = r?.variance ?? [];
      toast.success(
        v.length
          ? `ตรวจรับแล้ว — มีส่วนต่าง ${v.length} รายการ บันทึกเป็นสินค้าขนส่ง`
          : "ตรวจรับครบ — สต๊อกเข้าสาขาแล้ว",
      );
      setRecv(null);
      qc.invalidateQueries({ queryKey: ["dispatch"] });
      qc.invalidateQueries({ queryKey: ["stock"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const openReceive = (d: any) => {
    setRecv(d);
    setRecvItems(
      d.items.map((i: any) => ({
        productId: i.productId,
        name: i.name,
        qty: i.qty,
        qtyReceived: i.qty, // ค่าเริ่มต้น = รับครบตามส่ง
      })),
    );
  };
  const recvVariance = recvItems.reduce(
    (s, i) => s + Math.max(0, i.qty - Number(i.qtyReceived || 0)),
    0,
  );

  const dests = (outlets ?? []).filter(
    (o: any) => o.type !== "DISTRIBUTION_CENTER" && o.hubId === form.fromHubId,
  );

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          {doc && (
            <a className="text-primary underline" href="/dispatch">
              ดูทั้งหมด
            </a>
          )}
          <p className="text-sm text-muted-foreground mt-1">
            {canDispatch
              ? "ศูนย์กระจายสินค้าส่งให้สาขา → สาขาตรวจรับ · คลิกแถวเพื่อดูรายการและผู้ดำเนินการ"
              : canReceive
                ? "ตรวจสอบจำนวนสินค้าที่รับจริงก่อนบันทึก"
                : "ติดตามสถานะการจัดส่งของสาขาในเขต"}
          </p>
        </div>
        {canDispatch ? (
          <Button
            onClick={() => {
              setForm({
                fromHubId: hubs?.[0]?.id,
                toOutletId: "",
                items: [{ productId: "", qty: 0 }],
              });
              setOpen(true);
            }}
          >
            <Plus /> สร้างใบส่งสินค้า
          </Button>
        ) : (
          canRequest && (
            <Button onClick={() => router.push("/stock-requests")}>
              <ClipboardList /> สั่งสินค้าเข้าร้าน
            </Button>
          )
        )}
      </div>

      {/* tabs */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-1 flex-wrap">
          {TABS.map((t) => (
            <Button
              key={t.key}
              size="sm"
              variant={tab === t.key ? "default" : "ghost"}
              onClick={() => setTab(t.key)}
            >
              {t.label}
              {count(t.key) > 0 && (
                <Badge variant="secondary" className="ml-1.5">
                  {count(t.key)}
                </Badge>
              )}
            </Button>
          ))}
        </div>
        {rows.length > 0 && (
          <SearchInput
            value={search.q}
            onChange={search.setQ}
            placeholder="ค้นหาเลขที่ DO / สาขา / ผู้สร้าง…"
            className="w-60"
          />
        )}
      </div>

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8"></TableHead>
              <TableHead>เลขที่ DO</TableHead>
              <TableHead>จาก → ไป</TableHead>
              <TableHead className="text-right">ส่ง (ชิ้น)</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead>ผู้สร้างใบ</TableHead>
              <TableHead>สร้างเมื่อ</TableHead>
              <TableHead className="text-right">จัดการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((d: any) => {
              const isOpen = expanded === d.id;
              return (
                <Fragment key={d.id}>
                  <TableRow
                    className="cursor-pointer"
                    onClick={() => setExpanded(isOpen ? null : d.id)}
                  >
                    <TableCell>
                      <ChevronRight
                        className={`h-4 w-4 text-muted-foreground transition-transform ${isOpen ? "rotate-90" : ""}`}
                      />
                    </TableCell>
                    <TableCell className="font-medium">{d.code}</TableCell>
                    <TableCell>
                      <span className="text-muted-foreground">{d.fromHub}</span>{" "}
                      → <span>{d.toOutlet}</span>
                    </TableCell>
                    <TableCell className="text-right num">
                      {fmt(d.qty)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={ST[d.status]?.v}>{ST[d.status]?.t}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {d.createdBy ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs">
                      {dt(d.createdAt)}
                    </TableCell>
                    <TableCell
                      className="text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {d.status === "DRAFT" && mayDispatch(d) && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={async () => {
                            const ok = await confirm({
                              title: "ยืนยันส่งสินค้านี้?",
                              description: `ระบบจะตัดสต๊อกศูนย์กระจายสินค้าตาม FEFO และสถานะเปลี่ยนเป็น “ส่งแล้ว · รอรับ”`,
                              confirmText: "ส่งสินค้า",
                            });
                            if (ok) dispatch.mutate(d.id);
                          }}
                          disabled={dispatch.isPending}
                        >
                          <Truck /> ส่งสินค้า
                        </Button>
                      )}
                      {d.status === "DISPATCHED" && mayReceive(d) && (
                        <Button size="sm" onClick={() => openReceive(d)}>
                          <PackageCheck /> ตรวจรับ
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                  {isOpen && (
                    <TableRow className="bg-muted/30 hover:bg-muted/30">
                      <TableCell colSpan={8} className="py-3">
                        <div className="px-2 space-y-3">
                          {/* รายการสินค้า */}
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                              รายการสินค้า
                            </p>
                            <div className="flex flex-wrap gap-2">
                              {d.items.map((i: any) => {
                                const diff =
                                  i.qtyReceived != null
                                    ? i.qtyReceived - i.qty
                                    : null;
                                return (
                                  <div
                                    key={i.productId}
                                    className="rounded-md border bg-card px-3 py-1.5 text-sm"
                                  >
                                    <span className="font-medium">
                                      {i.name}
                                    </span>
                                    <span className="text-muted-foreground">
                                      {" "}
                                      · ส่ง {fmt(i.qty)}
                                    </span>
                                    {i.qtyReceived != null && (
                                      <>
                                        <span> → รับ {fmt(i.qtyReceived)}</span>
                                        {diff !== 0 && (
                                          <span className="text-destructive">
                                            {" "}
                                            (ต่าง {fmt(diff!)})
                                          </span>
                                        )}
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                          {/* ผู้ดำเนินการ + เวลา */}
                          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
                            <span className="inline-flex items-center gap-1.5">
                              <User className="h-3.5 w-3.5" /> ผู้สร้างใบ:{" "}
                              <b className="text-foreground">
                                {d.createdBy ?? "—"}
                              </b>{" "}
                              · {dt(d.createdAt)}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <Truck className="h-3.5 w-3.5" /> ผู้ส่ง:{" "}
                              <b className="text-foreground">
                                {d.dispatchedBy ?? "ยังไม่ส่ง"}
                              </b>
                              {d.dispatchedAt && ` · ${dt(d.dispatchedAt)}`}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                              <PackageCheck className="h-3.5 w-3.5" /> ผู้ตรวจรับ:{" "}
                              <b className="text-foreground">
                                {d.receivedBy ?? "ยังไม่รับ"}
                              </b>
                              {d.receivedAt && ` · ${dt(d.receivedAt)}`}
                            </span>
                          </div>
                          {d.note && (
                            <p className="text-xs text-muted-foreground">
                              หมายเหตุ: {d.note}
                            </p>
                          )}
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
                  colSpan={8}
                  className="text-center text-muted-foreground py-10"
                >
                  <Truck className="mx-auto mb-2 h-6 w-6 opacity-40" />
                  ไม่มีใบส่งสินค้าในสถานะนี้
                </TableCell>
              </TableRow>
            )}
            {shown.length > 0 && search.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-10"
                >
                  ไม่พบใบส่งสินค้าที่ตรงกับคำว่า “{search.q}”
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

      {/* สร้างใบส่งสินค้า */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>สร้างใบส่งสินค้า</DialogTitle>
            <DialogDescription>
              เลือกศูนย์กระจายสินค้าต้นทางและสาขาปลายทาง แล้วระบุรายการที่จะส่ง
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">จากศูนย์กระจายสินค้า</label>
                <Select
                  value={form.fromHubId}
                  onValueChange={(v) => setForm({ ...form, fromHubId: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="เลือก hub" />
                  </SelectTrigger>
                  <SelectContent>
                    {(hubs ?? []).map((h: any) => (
                      <SelectItem key={h.id} value={h.id}>
                        {h.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium">ไปสาขา</label>
                <Select
                  value={form.toOutletId}
                  onValueChange={(v) => setForm({ ...form, toOutletId: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="เลือกสาขา" />
                  </SelectTrigger>
                  <SelectContent>
                    {dests.map((o: any) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">รายการสินค้า</label>
              {form.items.map((it: any, i: number) => (
                <div key={i} className="space-y-1">
                  <div className="flex gap-2">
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
                          items: form.items.filter(
                            (_: any, x: number) => x !== i,
                          ),
                        })
                      }
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                  {(() => {
                    const pv = fefoPreview(i);
                    if (!pv) return null;
                    return (
                      <p
                        className={`text-xs px-1 ${pv.short ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {pv.short
                          ? "สต๊อก DC ไม่พอ (หรือเหลือแต่ lot หมดอายุ) — "
                          : "ระบบจะหยิบ (FEFO): "}
                        {pv.picks
                          .map(
                            (p) =>
                              `${p.lotCode} ×${fmt(p.qty)} (หมดอายุ ${p.expiryDate})`,
                          )
                          .join(" + ") || "ไม่มี lot ใช้ได้"}
                      </p>
                    );
                  })()}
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
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>
              บันทึกเป็นร่าง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ตรวจรับ — กรอกจำนวนรับจริงรายสินค้า */}
      <Dialog open={!!recv} onOpenChange={(o) => !o && setRecv(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ตรวจรับ {recv?.code}</DialogTitle>
            <DialogDescription>
              จาก {recv?.fromHub} — กรอกจำนวนที่รับจริงแต่ละรายการ
              ส่วนต่างจะถูกบันทึกเป็นสินค้าขนส่งอัตโนมัติ
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <div className="grid grid-cols-[1fr_auto_auto] gap-2 text-xs text-muted-foreground px-1">
              <span>สินค้า</span>
              <span className="text-right">ส่งมา</span>
              <span className="text-right w-24">รับจริง</span>
            </div>
            {recvItems.map((it, i) => {
              const short = Number(it.qtyReceived || 0) < it.qty;
              return (
                <div
                  key={it.productId}
                  className="grid grid-cols-[1fr_auto_auto] items-center gap-2 border-b last:border-0 py-1.5"
                >
                  <span className="text-sm font-medium">{it.name}</span>
                  <span className="text-sm num text-right text-muted-foreground">
                    {fmt(it.qty)}
                  </span>
                  <Input
                    type="number"
                    className={`w-24 text-right ${short ? "border-destructive" : ""}`}
                    value={it.qtyReceived}
                    onChange={(e) => {
                      const n = [...recvItems];
                      n[i].qtyReceived = e.target.value;
                      setRecvItems(n);
                    }}
                  />
                </div>
              );
            })}
            {recvVariance > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-destructive pt-1">
                <AlertTriangle className="h-3.5 w-3.5" />
                ส่วนต่างรวม {fmt(recvVariance)} ชิ้น จะบันทึกเป็นสินค้าขนส่ง
              </p>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRecv(null)}>
              ยกเลิก
            </Button>
            <Button
              onClick={() => receive.mutate()}
              disabled={receive.isPending}
            >
              <PackageCheck /> ยืนยันตรวจรับ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
