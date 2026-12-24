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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Plus, CalendarClock, Truck } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { hasPerm } from "@/lib/rbac";
import { fmt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";
import { SearchInput, useSearch } from "@/components/Search";

const ST: Record<string, { v: any; t: string }> = {
  PLANNED: { v: "muted", t: "วางแผน" },
  DEPARTED: { v: "warning", t: "ออกส่งแล้ว" },
  COMPLETED: { v: "success", t: "จบรอบ" },
  CANCELLED: { v: "destructive", t: "ยกเลิก" },
};

export default function TripsPage() {
  const outlet = useOutlet();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite = hasPerm(perms, "trip.write");

  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [form, setForm] = useState<any>({
    routeName: "",
    scheduledDate: new Date().toISOString().slice(0, 10),
    driverName: "",
    dispatchIds: [] as string[],
  });

  const tripsQueryState = useQuery({
    queryKey: ["trips", outlet],
    queryFn: () => api(`/trips${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: trips } = tripsQueryState;
  const dosQueryState = useQuery({
    queryKey: ["dispatch", outlet],
    queryFn: () => api(`/dispatch${outlet ? `?outletId=${outlet}` : ""}`),
    enabled: canWrite,
  });
  const { data: dos } = dosQueryState;
  const mineQueryState = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
  });
  const { data: mine } = mineQueryState;
  const dcId =
    outlet ??
    (mine?.outlets ?? []).find((o: any) => o.type === "DISTRIBUTION_CENTER")
      ?.id;

  const rows = (trips ?? []) as any[];
  const search = useSearch(rows);
  const pg = usePagination(search.rows, 10, search.q);
  const draftDos = ((dos ?? []) as any[]).filter(
    (d) => d.status === "DRAFT" && !d.trip && (!dcId || d.fromHubId === dcId),
  );

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["trips"] });
    qc.invalidateQueries({ queryKey: ["dispatch"] });
    qc.invalidateQueries({ queryKey: ["stock"] });
    qc.invalidateQueries({ queryKey: ["lots"] });
  };

  const create = useMutation({
    mutationFn: () =>
      api("/trips", {
        method: "POST",
        body: JSON.stringify({
          dcId,
          routeName: form.routeName,
          scheduledDate: form.scheduledDate,
          driverName: form.driverName || undefined,
          dispatchIds: form.dispatchIds,
        }),
      }),
    onSuccess: () => {
      toast.success("สร้างรอบส่งเรียบร้อย", {
        description: "ผูกใบส่งสินค้าเข้ากับรอบนี้แล้ว พร้อมกดออกรอบ",
      });
      setCreateOpen(false);
      setForm({
        routeName: "",
        scheduledDate: new Date().toISOString().slice(0, 10),
        driverName: "",
        dispatchIds: [],
      });
      invalidate();
    },
    onError: (e: any) => toast.error(e.message),
  });
  const depart = useMutation({
    mutationFn: (id: string) => api(`/trips/${id}/depart`, { method: "POST" }),
    onSuccess: (r: any) => {
      toast.success(`ออกรอบแล้ว — ส่ง ${r.dispatched} ใบ (ระบบหยิบแบบ FEFO)`);
      setDetail(null);
      invalidate();
    },
    onError: (e: any) => toast.error(e.message),
  });
  const complete = useMutation({
    mutationFn: (id: string) =>
      api(`/trips/${id}/complete`, { method: "POST" }),
    onSuccess: () => {
      toast.success("จบรอบส่งเรียบร้อย", {
        description: "รอบนี้ถูกปิดและแก้ไขไม่ได้แล้ว",
      });
      setDetail(null);
      invalidate();
    },
    onError: (e: any) => toast.error(e.message),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api(`/trips/${id}/cancel`, { method: "PATCH" }),
    onSuccess: () => {
      toast.success("ยกเลิกรอบส่งเรียบร้อย", {
        description: "รอบและใบส่งที่ผูกไว้ถูกยกเลิกแล้ว",
      });
      setDetail(null);
      invalidate();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const openDetail = async (t: any) => {
    const d = await api(`/trips/${t.id}`);
    setDetail(d);
  };

  const failure = queryFailure([
    tripsQueryState,
    dosQueryState,
    mineQueryState,
  ]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          <p className="text-sm text-muted-foreground mt-1">
            1 เที่ยว = หลายใบส่งตามสายทาง · ออกรอบแล้วระบบหยิบสินค้าหมดอายุก่อน (FEFO)
            ทุกใบ
          </p>
        </div>
        {canWrite && dcId && (
          <Button onClick={() => setCreateOpen(true)}>
            <Plus /> สร้างรอบส่ง
          </Button>
        )}
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
          <div className="text-sm font-semibold">รอบส่งทั้งหมด</div>
          {rows.length > 0 && (
            <SearchInput
              value={search.q}
              onChange={search.setQ}
              placeholder="ค้นหารหัสรอบ/สายทาง/คนขับ…"
              className="w-60"
            />
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>รหัสรอบ</TableHead>
              <TableHead>สายทาง</TableHead>
              <TableHead>วันที่ส่ง</TableHead>
              <TableHead>คนขับ</TableHead>
              <TableHead className="text-right">ใบส่ง</TableHead>
              <TableHead className="text-right">รับแล้ว</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead>ผู้สร้าง</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((t: any) => (
              <TableRow
                key={t.id}
                className="cursor-pointer"
                onClick={() => openDetail(t)}
              >
                <TableCell className="font-mono text-xs">{t.code}</TableCell>
                <TableCell className="font-medium">{t.routeName}</TableCell>
                <TableCell className="text-muted-foreground">
                  {t.scheduledDate}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {t.driverName ?? "—"}
                </TableCell>
                <TableCell className="text-right num">{t.doCount}</TableCell>
                <TableCell className="text-right num">
                  {t.receivedCount}
                </TableCell>
                <TableCell>
                  <Badge variant={ST[t.status]?.v}>{ST[t.status]?.t}</Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {t.createdBy ?? "—"}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-8"
                >
                  ยังไม่มีรอบส่ง
                </TableCell>
              </TableRow>
            )}
            {rows.length > 0 && search.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-8"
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
        />
      </Card>

      {/* สร้างรอบ */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>สร้างรอบส่ง</DialogTitle>
            <DialogDescription>
              เลือกใบส่งสถานะร่างที่จะไปในเที่ยวนี้ (ผูกเพิ่ม/ถอดทีหลังได้)
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">สายทาง</label>
                <Input
                  className="mt-1"
                  value={form.routeName}
                  placeholder="เช่น สายอุดรเมือง"
                  onChange={(e) =>
                    setForm({ ...form, routeName: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="text-sm font-medium">วันที่ส่ง</label>
                <Input
                  className="mt-1"
                  type="date"
                  value={form.scheduledDate}
                  onChange={(e) =>
                    setForm({ ...form, scheduledDate: e.target.value })
                  }
                />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">คนขับ (ไม่บังคับ)</label>
              <Input
                className="mt-1"
                value={form.driverName}
                onChange={(e) =>
                  setForm({ ...form, driverName: e.target.value })
                }
              />
            </div>
            <div>
              <label className="text-sm font-medium">ใบส่งในเที่ยวนี้</label>
              <div className="mt-1 max-h-48 overflow-y-auto rounded-lg border divide-y">
                {draftDos.length === 0 && (
                  <div className="p-3 text-sm text-muted-foreground">
                    ไม่มีใบส่งร่างที่ยังไม่ผูกรอบ
                  </div>
                )}
                {draftDos.map((d: any) => (
                  <label
                    key={d.id}
                    className="flex items-center gap-2 p-2.5 text-sm cursor-pointer hover:bg-muted"
                  >
                    <input
                      type="checkbox"
                      checked={form.dispatchIds.includes(d.id)}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          dispatchIds: e.target.checked
                            ? [...form.dispatchIds, d.id]
                            : form.dispatchIds.filter(
                                (x: string) => x !== d.id,
                              ),
                        })
                      }
                    />
                    <span className="font-mono text-xs">{d.code}</span>
                    <span>ไป {d.toOutlet}</span>
                    <span className="ml-auto num text-muted-foreground">
                      {fmt(d.qty)} ชิ้น
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              ยกเลิก
            </Button>
            <Button
              onClick={() => create.mutate()}
              disabled={create.isPending || !form.routeName}
            >
              สร้างรอบ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* รายละเอียดรอบ */}
      <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {detail?.code} · {detail?.routeName}
            </DialogTitle>
            <DialogDescription>
              สถานะ: {ST[detail?.status]?.t} · วันที่ส่ง {detail?.scheduledDate}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 max-h-[45vh] overflow-y-auto">
            {(detail?.dispatches ?? []).map((d: any) => (
              <div
                key={d.id}
                className="flex items-center justify-between border-b last:border-0 py-2 text-sm"
              >
                <div>
                  <span className="font-mono text-xs">{d.code}</span>
                  <span className="ml-2">ไป {d.toOutlet}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="num text-muted-foreground">
                    {fmt(d.qty)} ชิ้น
                  </span>
                  <Badge
                    variant={
                      d.status === "RECEIVED"
                        ? "success"
                        : d.status === "DISPATCHED"
                          ? "warning"
                          : "muted"
                    }
                  >
                    {d.status === "RECEIVED"
                      ? "รับแล้ว"
                      : d.status === "DISPATCHED"
                        ? "รอรับ"
                        : d.status === "DRAFT"
                          ? "ร่าง"
                          : "ยกเลิก"}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
          {canWrite && detail?.status === "PLANNED" && (
            <DialogFooter>
              <Button
                variant="ghost"
                onClick={async () => {
                  const ok = await confirm({
                    title: "ยกเลิกรอบส่งนี้?",
                    description: "รอบและใบส่งที่ผูกรวมจะถูกระงับ การกระทำนี้ย้อนกลับไม่ได้",
                    confirmText: "ยกเลิกรอบ",
                    destructive: true,
                  });
                  if (ok) cancel.mutate(detail.id);
                }}
                disabled={cancel.isPending}
              >
                ยกเลิกรอบ
              </Button>
              <Button
                onClick={async () => {
                  const ok = await confirm({
                    title: "ยืนยันออกรอบส่ง?",
                    description: "ระบบจะหยิบสินค้าแบบ FEFO และตัดสต๊อกทุกใบส่งในเที่ยวนี้",
                    confirmText: "ออกรอบ",
                  });
                  if (ok) depart.mutate(detail.id);
                }}
                disabled={depart.isPending}
              >
                <Truck /> ออกรอบ (ส่งทุกใบ)
              </Button>
            </DialogFooter>
          )}
          {canWrite && detail?.status === "DEPARTED" && (
            <DialogFooter>
              <Button
                onClick={async () => {
                  const ok = await confirm({
                    title: "ยืนยันจบรอบส่ง?",
                    description: "รอบส่งนี้จะถูกปิดและไม่สามารถแก้ไขได้อีก",
                    confirmText: "จบรอบ",
                  });
                  if (ok) complete.mutate(detail.id);
                }}
                disabled={
                  complete.isPending ||
                  (detail?.dispatches ?? []).some(
                    (d: any) =>
                      d.status !== "RECEIVED" && d.status !== "CANCELLED",
                  )
                }
              >
                จบรอบ (ทุกใบตรวจรับแล้ว)
              </Button>
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
