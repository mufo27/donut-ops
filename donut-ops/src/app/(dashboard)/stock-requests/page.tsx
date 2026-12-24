"use client";
import { queryFailure } from "@/components/QueryStatus";
import { useSearchParams } from "next/navigation";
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
  ClipboardList,
  ChevronRight,
  CheckCheck,
  XCircle,
  Trash2,
  Truck,
  CalendarClock,
  Boxes,
  Eye,
  User,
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
  const destinationsQueryState = useQuery({
    queryKey: ["request-destinations"],
    queryFn: () => api("/outlets/dispatchable"),
    enabled: role === "STORE_MANAGER" || role === "HQ_ADMIN",
  });
  const { data: destinations } = destinationsQueryState;
  const canCreate =
    hasPerm(perms, "stockrequest.write") &&
    !!destinations?.some(
      (d: { id: string; hubId: string | null }) => d.id === outlet && d.hubId,
    );
  const isHub = hasPerm(perms, "stockrequest.review");

  const [tab, setTab] = useState<"PENDING" | "ALL">(doc ? "ALL" : "PENDING");
  const [detail, setDetail] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ items: [] });
  const [approve, setApprove] = useState<any>(null); // ใบที่กำลังอนุมัติ
  const [approveItems, setApproveItems] = useState<any[]>([]);

  const listQueryState = useQuery({
    queryKey: ["stock-requests", outlet],
    queryFn: () => api(`/stock-requests${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: list } = listQueryState;
  const productsQueryState = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
  });
  const { data: products } = productsQueryState;
  const hubStockQueryState = useQuery({
    queryKey: ["hub-stock"],
    queryFn: () => api("/stock"),
    enabled: isHub,
  });
  const { data: hubStock } = hubStockQueryState;
  // key = outletId:productId — กันสต๊อกคนละสาขาปนกัน (admin เห็นหลาย outlet)
  const stockByKey: Record<string, number> = {};
  (hubStock ?? []).forEach((s: any) => {
    if (s.productId) stockByKey[`${s.outletId}:${s.productId}`] = s.qty;
  });

  const colCount = 7 + (isHub || canCreate ? 1 : 0);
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

  const failure = queryFailure([
    destinationsQueryState,
    listQueryState,
    productsQueryState,
    hubStockQueryState,
  ]);
  if (failure) return failure;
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
              <TableHead className="whitespace-nowrap">เลขที่</TableHead>
              <TableHead>สาขาที่สั่ง</TableHead>
              <TableHead className="whitespace-nowrap">ผู้สั่ง</TableHead>
              <TableHead className="text-right whitespace-nowrap">
                จำนวนรวม
              </TableHead>
              <TableHead className="whitespace-nowrap">ต้องการรับ</TableHead>
              <TableHead className="whitespace-nowrap">สถานะ</TableHead>
              <TableHead className="whitespace-nowrap">สร้างเมื่อ</TableHead>
              {(isHub || canCreate) && (
                <TableHead className="text-right whitespace-nowrap">
                  จัดการ
                </TableHead>
              )}
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((r: any) => (
              <TableRow
                key={r.id}
                tabIndex={0}
                className="cursor-pointer transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                onClick={() => setDetail(r)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetail(r);
                  }
                }}
              >
                <TableCell className="font-medium num whitespace-nowrap">
                  {r.code}
                </TableCell>
                <TableCell className="font-medium">{r.outlet}</TableCell>
                <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                  {r.createdBy ?? "—"}
                </TableCell>
                <TableCell className="text-right num font-medium whitespace-nowrap">
                  {fmt(r.qty)} ชิ้น
                </TableCell>
                <TableCell className="text-muted-foreground text-xs num whitespace-nowrap">
                  {r.needByDate ? (
                    <span className="inline-flex items-center gap-1">
                      <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                      {dt(r.needByDate)}
                    </span>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Badge variant={ST[r.status]?.v}>{ST[r.status]?.t}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground text-xs num whitespace-nowrap">
                  {dt(r.createdAt)}
                </TableCell>
                {(isHub || canCreate) && (
                  <TableCell
                    className="text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1">
                      {r.status === "PENDING" && isHub && (
                        <>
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
                        </>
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
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-muted-foreground"
                        title="ดูรายละเอียด"
                        aria-label={`ดูรายละเอียด ${r.code}`}
                        onClick={() => setDetail(r)}
                      >
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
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

      {/* รายละเอียดใบสั่งสินค้า */}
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
                  <span className="font-medium text-foreground">
                    {detail.outlet}
                  </span>
                  <span>→</span>
                  <span>{detail.hub}</span>
                </DialogDescription>
              </DialogHeader>

              {/* สรุปภาพรวม */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    จำนวนรายการ / ขอรวม
                  </p>
                  <p className="text-base font-semibold num mt-0.5">
                    {fmt(detail.items?.length ?? 0)} รายการ · {fmt(detail.qty)}{" "}
                    ชิ้น
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    ต้องการรับภายใน
                  </p>
                  <p className="text-sm font-medium num mt-1">
                    {detail.needByDate ? dt(detail.needByDate) : "ไม่ระบุ"}
                  </p>
                </div>
                <div className="rounded-lg border bg-muted/30 px-3.5 py-2.5 col-span-2 sm:col-span-1">
                  <p className="text-[11px] font-medium text-muted-foreground">
                    ใบส่งสินค้าที่อ้างอิง
                  </p>
                  <p className="text-sm font-medium num mt-1 truncate">
                    {detail.dispatchCode ?? "—"}
                  </p>
                </div>
              </div>

              {/* รายการที่สั่ง */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  รายการสินค้าที่สั่ง
                </h4>
                <div className="rounded-lg border overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/40 hover:bg-muted/40">
                        <TableHead>สินค้า</TableHead>
                        <TableHead className="text-right w-28">
                          จำนวนขอ (ชิ้น)
                        </TableHead>
                        <TableHead className="text-right w-28">
                          อนุมัติส่ง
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
                        .map((i: any) => (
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
                            <TableCell
                              className={`text-right num font-medium ${
                                i.qtyApproved != null
                                  ? "text-success"
                                  : "text-muted-foreground"
                              }`}
                            >
                              {i.qtyApproved != null ? fmt(i.qtyApproved) : "—"}
                            </TableCell>
                          </TableRow>
                        ))}
                      <TableRow className="bg-muted/20 hover:bg-muted/20 font-semibold">
                        <TableCell>รวมทั้งหมด</TableCell>
                        <TableCell className="text-right num">
                          {fmt(detail.qty)}
                        </TableCell>
                        <TableCell className="text-right num text-success">
                          {detail.items?.some((i: any) => i.qtyApproved != null)
                            ? fmt(
                                detail.items.reduce(
                                  (s: number, i: any) =>
                                    s + (i.qtyApproved ?? 0),
                                  0,
                                ),
                              )
                            : "—"}
                        </TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* ผู้ดำเนินการ */}
              <div className="grid sm:grid-cols-2 gap-2.5">
                <div className="flex items-start gap-2.5 rounded-lg border px-3 py-2.5">
                  <User className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">ผู้สั่ง</p>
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
                  <CheckCheck className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[11px] text-muted-foreground">
                      {detail.status === "REJECTED" ? "ผู้ปฏิเสธ" : "ผู้อนุมัติ"}
                    </p>
                    <p className="text-sm font-medium truncate">
                      {detail.handledBy ?? "รอดำเนินการ"}
                    </p>
                    {detail.handledAt && (
                      <p className="text-xs text-muted-foreground num inline-flex items-center gap-1 mt-0.5">
                        <CalendarClock className="h-3 w-3 shrink-0" />
                        {dt(detail.handledAt)}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {detail.dispatchCode && (
                <p className="text-xs text-muted-foreground">
                  สร้างใบส่งสินค้าแล้ว:{" "}
                  <b className="text-foreground num">{detail.dispatchCode}</b>{" "}
                  (ไปกดส่งที่เมนู “ส่งสินค้า”)
                </p>
              )}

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
                {detail.status === "PENDING" && isHub && (
                  <>
                    <Button
                      variant="outline"
                      onClick={async () => {
                        const ok = await confirm({
                          title: "ปฏิเสธคำขอนี้?",
                          description: `ใบสั่งสินค้า ${detail.code} จะถูกปฏิเสธและแจ้งกลับสาขา`,
                          confirmText: "ปฏิเสธ",
                          destructive: true,
                        });
                        if (ok) {
                          const id = detail.id;
                          setDetail(null);
                          act.mutate({ id, action: "reject" });
                        }
                      }}
                    >
                      <XCircle /> ปฏิเสธ
                    </Button>
                    <Button
                      onClick={() => {
                        const target = detail;
                        setDetail(null);
                        openApprove(target);
                      }}
                    >
                      <CheckCheck /> อนุมัติเป็นใบส่ง
                    </Button>
                  </>
                )}
                {detail.status === "PENDING" && !isHub && canCreate && (
                  <Button
                    variant="destructive"
                    onClick={async () => {
                      const ok = await confirm({
                        title: "ยกเลิกใบสั่งสินค้านี้?",
                        description: `ใบสั่งสินค้า ${detail.code} จะถูกยกเลิกและส่งไปศูนย์ไม่ได้แล้ว`,
                        confirmText: "ยกเลิกใบสั่ง",
                        destructive: true,
                      });
                      if (ok) {
                        const id = detail.id;
                        setDetail(null);
                        act.mutate({ id, action: "cancel" });
                      }
                    }}
                  >
                    <Trash2 className="h-4 w-4" /> ยกเลิกใบสั่ง
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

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
