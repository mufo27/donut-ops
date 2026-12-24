"use client";
import { queryFailure } from "@/components/QueryStatus";
import { useSearchParams } from "next/navigation";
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
  User,
  AlertTriangle,
  Eye,
  Route,
  CalendarClock,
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
  const [detail, setDetail] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ items: [] });
  const [recv, setRecv] = useState<any>(null); // DO ที่กำลังตรวจรับ
  const [recvItems, setRecvItems] = useState<any[]>([]);

  const listQueryState = useQuery({
    queryKey: ["dispatch", outlet],
    queryFn: () => api(`/dispatch${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: list } = listQueryState;
  const hubsQueryState = useQuery({
    queryKey: ["hubs"],
    queryFn: () => api("/outlets/hubs"),
    enabled: canDispatch,
  });
  const { data: hubs } = hubsQueryState;
  const outletsQueryState = useQuery({
    queryKey: ["outlets-dispatchable"],
    queryFn: () => api("/outlets/dispatchable"),
    enabled: canDispatch || hasPerm(perms, "stockrequest.write"),
  });
  const { data: outlets } = outletsQueryState;
  const productsQueryState = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
    enabled: canDispatch,
  });
  const { data: products } = productsQueryState;
  // lot ที่ DC ต้นทาง — ใช้พรีวิวว่าระบบจะหยิบ lot ไหนบ้าง (FEFO)
  const dcLotsQueryState = useQuery({
    queryKey: ["dc-lots", form.fromHubId],
    queryFn: () => api(`/stock/lots?outletId=${form.fromHubId}`),
    enabled: open && !!form.fromHubId,
  });
  const { data: dcLots } = dcLotsQueryState;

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

  const failure = queryFailure([
    listQueryState,
    hubsQueryState,
    outletsQueryState,
    productsQueryState,
    dcLotsQueryState,
  ]);
  if (failure) return failure;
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
              <TableHead className="whitespace-nowrap">เลขที่ DO</TableHead>
              <TableHead>จาก → ไป</TableHead>
              <TableHead className="text-right whitespace-nowrap">
                ส่ง (ชิ้น)
              </TableHead>
              <TableHead className="whitespace-nowrap">สถานะ</TableHead>
              <TableHead className="whitespace-nowrap">ผู้สร้างใบ</TableHead>
              <TableHead className="whitespace-nowrap">สร้างเมื่อ</TableHead>
              <TableHead className="text-right whitespace-nowrap">
                จัดการ
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((d: any) => (
              <TableRow
                key={d.id}
                tabIndex={0}
                className="cursor-pointer transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                onClick={() => setDetail(d)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetail(d);
                  }
                }}
              >
                <TableCell className="font-medium num whitespace-nowrap">
                  {d.code}
                </TableCell>
                <TableCell>
                  <span className="text-muted-foreground">{d.fromHub}</span>{" "}
                  <span className="text-muted-foreground">→</span>{" "}
                  <span className="font-medium">{d.toOutlet}</span>
                </TableCell>
                <TableCell className="text-right num font-medium">
                  {fmt(d.qty)}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Badge variant={ST[d.status]?.v}>{ST[d.status]?.t}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                  {d.createdBy ?? "—"}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs num whitespace-nowrap">
                  {dt(d.createdAt)}
                </TableCell>
                <TableCell
                  className="text-right whitespace-nowrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="inline-flex items-center justify-end gap-1.5">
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
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-muted-foreground"
                      title="ดูรายละเอียด"
                      aria-label={`ดูรายละเอียด ${d.code}`}
                      onClick={() => setDetail(d)}
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {shown.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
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
                  colSpan={7}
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

      {/* รายละเอียดใบส่งสินค้า */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          {detail && (
            <>
              <DialogHeader className="pr-8">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <DialogTitle className="num text-xl">
                    {detail.code}
                  </DialogTitle>
                  <Badge variant={ST[detail.status]?.v}>
                    {ST[detail.status]?.t}
                  </Badge>
                </div>
                <DialogDescription className="flex items-center gap-1.5 flex-wrap pt-0.5">
                  <Route className="h-3.5 w-3.5 shrink-0" />
                  <span>{detail.fromHub}</span>
                  <span>→</span>
                  <span className="font-medium text-foreground">
                    {detail.toOutlet}
                  </span>
                </DialogDescription>
              </DialogHeader>

              {/* สรุปภาพรวม */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    จำนวนรายการ / ส่งรวม
                  </p>
                  <p className="text-base font-semibold num mt-0.5">
                    {fmt(detail.items?.length ?? 0)} รายการ · {fmt(detail.qty)}{" "}
                    ชิ้น
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    จำนวนรับจริง
                  </p>
                  <p className="text-base font-semibold num mt-0.5">
                    {detail.status === "RECEIVED"
                      ? `${fmt(detail.qtyReceived)} ชิ้น`
                      : "ยังไม่ตรวจรับ"}
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5 col-span-2 sm:col-span-1">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    รอบส่งที่ผูก
                  </p>
                  <p className="text-sm font-medium mt-0.5 truncate">
                    {detail.trip ? (
                      <span className="num">
                        {detail.trip.code}
                        {detail.trip.routeName
                          ? ` · ${detail.trip.routeName}`
                          : ""}
                      </span>
                    ) : (
                      "—"
                    )}
                  </p>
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
                        <TableHead className="text-right w-24">
                          ส่ง (ชิ้น)
                        </TableHead>
                        <TableHead className="text-right w-24">รับจริง</TableHead>
                        <TableHead className="text-right w-24">
                          ส่วนต่าง
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {[...(detail.items ?? [])]
                        .sort((a: any, b: any) =>
                          String(a.name ?? "").localeCompare(
                            String(b.name ?? ""),
                            "th",
                          ),
                        )
                        .map((i: any) => {
                          const diff =
                            i.qtyReceived != null
                              ? i.qtyReceived - i.qty
                              : null;
                          return (
                            <TableRow key={i.productId}>
                              <TableCell>
                                <div className="font-medium text-sm">
                                  {i.name}
                                </div>
                                {i.sku && (
                                  <div className="text-xs text-muted-foreground num">
                                    {i.sku}
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-right num font-medium">
                                {fmt(i.qty)}
                              </TableCell>
                              <TableCell className="text-right num">
                                {i.qtyReceived != null
                                  ? fmt(i.qtyReceived)
                                  : "—"}
                              </TableCell>
                              <TableCell
                                className={`text-right num font-medium ${
                                  diff != null && diff !== 0
                                    ? "text-destructive"
                                    : "text-muted-foreground"
                                }`}
                              >
                                {diff == null
                                  ? "—"
                                  : diff === 0
                                    ? "0"
                                    : diff > 0
                                      ? `+${fmt(diff)}`
                                      : fmt(diff)}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      <TableRow className="bg-muted/20 hover:bg-muted/20 font-semibold">
                        <TableCell>รวมทั้งหมด</TableCell>
                        <TableCell className="text-right num">
                          {fmt(detail.qty)}
                        </TableCell>
                        <TableCell className="text-right num">
                          {detail.status === "RECEIVED"
                            ? fmt(detail.qtyReceived)
                            : "—"}
                        </TableCell>
                        <TableCell
                          className={`text-right num ${
                            detail.status === "RECEIVED" &&
                            detail.qtyReceived - detail.qty !== 0
                              ? "text-destructive"
                              : "text-muted-foreground"
                          }`}
                        >
                          {detail.status === "RECEIVED"
                            ? detail.qtyReceived - detail.qty > 0
                              ? `+${fmt(detail.qtyReceived - detail.qty)}`
                              : fmt(detail.qtyReceived - detail.qty)
                            : "—"}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* ผู้ดำเนินการและเวลา */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  ผู้ดำเนินการและไทม์ไลน์
                </h4>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  <div className="flex items-start gap-2.5 rounded-lg border px-3 py-2.5">
                    <User className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted-foreground">
                        ผู้สร้างใบ
                      </p>
                      <p className="text-sm font-medium truncate">
                        {detail.createdBy ?? "—"}
                      </p>
                      <p className="text-xs text-muted-foreground num inline-flex items-center gap-1 mt-0.5">
                        <CalendarClock className="h-3 w-3 shrink-0" />
                        {dt(detail.createdAt)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-lg border px-3 py-2.5">
                    <Truck className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted-foreground">ผู้ส่ง</p>
                      <p className="text-sm font-medium truncate">
                        {detail.dispatchedBy ?? "ยังไม่ส่ง"}
                      </p>
                      {detail.dispatchedAt && (
                        <p className="text-xs text-muted-foreground num inline-flex items-center gap-1 mt-0.5">
                          <CalendarClock className="h-3 w-3 shrink-0" />
                          {dt(detail.dispatchedAt)}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-lg border px-3 py-2.5">
                    <PackageCheck className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-[11px] text-muted-foreground">
                        ผู้ตรวจรับ
                      </p>
                      <p className="text-sm font-medium truncate">
                        {detail.receivedBy ?? "ยังไม่รับ"}
                      </p>
                      {detail.receivedAt && (
                        <p className="text-xs text-muted-foreground num inline-flex items-center gap-1 mt-0.5">
                          <CalendarClock className="h-3 w-3 shrink-0" />
                          {dt(detail.receivedAt)}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {detail.note && (
                <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5 text-sm">
                  <span className="text-xs font-semibold text-muted-foreground block mb-0.5">
                    หมายเหตุ
                  </span>
                  <span>{detail.note}</span>
                </div>
              )}

              <DialogFooter className="gap-2 sm:gap-0">
                <Button variant="outline" onClick={() => setDetail(null)}>
                  ปิด
                </Button>
                {detail.status === "DRAFT" && mayDispatch(detail) && (
                  <Button
                    disabled={dispatch.isPending}
                    onClick={async () => {
                      const ok = await confirm({
                        title: "ยืนยันส่งสินค้านี้?",
                        description: `ระบบจะตัดสต๊อกศูนย์กระจายสินค้าตาม FEFO และสถานะเปลี่ยนเป็น “ส่งแล้ว · รอรับ”`,
                        confirmText: "ส่งสินค้า",
                      });
                      if (ok) {
                        const id = detail.id;
                        setDetail(null);
                        dispatch.mutate(id);
                      }
                    }}
                  >
                    <Truck /> ส่งสินค้า
                  </Button>
                )}
                {detail.status === "DISPATCHED" && mayReceive(detail) && (
                  <Button
                    onClick={() => {
                      const target = detail;
                      setDetail(null);
                      openReceive(target);
                    }}
                  >
                    <PackageCheck /> ตรวจรับ
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
