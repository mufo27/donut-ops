"use client";
import { queryFailure } from "@/components/QueryStatus";
import { PageHeader } from "@/components/PageHeader";
import { useState } from "react";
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
import { Plus, Trash2 } from "lucide-react";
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

const REASONS = [
  "หมดอายุ",
  "สั่งเกินความต้องการ",
  "เสียหายระหว่างขนส่ง",
  "คุณภาพไม่ผ่าน",
  "อื่นๆ",
];

export default function WastePage() {
  const outlet = useOutlet();
  const viewScope = useViewScope();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const showCost = hasPerm(perms, "finance.read");
  const canWrite = hasPerm(perms, "waste.write");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({});

  const wasteQs = scopeParams(viewScope).toString();
  const listQueryState = useQuery({
    queryKey: ["waste", wasteQs],
    queryFn: () => api(`/waste${wasteQs ? `?${wasteQs}` : ""}`),
  });
  const { data: list } = listQueryState;
  const productsQueryState = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
    enabled: canWrite,
  });
  const { data: products } = productsQueryState;
  const mineQueryState = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
    enabled: canWrite,
  });
  const { data: mine } = mineQueryState;
  // lot ของสินค้า+สาขาที่เลือก (ไม่เลือก lot = ระบบหักแบบ FEFO)
  const wasteOutlet = form.outletId || outlet;
  const lotOptionsQueryState = useQuery({
    queryKey: ["waste-lots", wasteOutlet, form.productId],
    queryFn: () =>
      api(`/stock/lots?outletId=${wasteOutlet}&productId=${form.productId}`),
    enabled: canWrite && !!form.productId && !!wasteOutlet,
  });
  const { data: lotOptions } = lotOptionsQueryState;

  const rows = (list ?? []) as any[];
  const search = useSearch(rows);
  const pg = usePagination(search.rows, 12, search.q);
  const totalCost = rows.reduce((s, r) => s + r.cost, 0);

  const create = useMutation({
    mutationFn: () =>
      api("/waste", {
        method: "POST",
        body: JSON.stringify({
          outletId: wasteOutlet,
          productId: form.productId,
          lotId: form.lotId || undefined,
          qty: Number(form.qty),
          reason: form.reason || undefined,
        }),
      }),
    onSuccess: (r: any) => {
      toast.success(
        !showCost
          ? "บันทึกของเสียแล้ว"
          : `บันทึกของเสียแล้ว — มูลค่าความเสียหาย ${bath(r.cost)}`,
      );
      setOpen(false);
      setForm({});
      qc.invalidateQueries({ queryKey: ["waste"] });
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["lots"] });
      qc.invalidateQueries({ queryKey: ["summary"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const failure = queryFailure([
    listQueryState,
    productsQueryState,
    mineQueryState,
    lotOptionsQueryState,
  ]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          <p className="text-sm text-muted-foreground mt-1">
            บันทึกสินค้าเสีย/หมดอายุ — ตัดสต๊อกตามล็อตอัตโนมัติ คิดมูลค่าจากต้นทุนล็อตจริง
          </p>
        </div>
        {canWrite && (
          <Button
            onClick={() => {
              setForm({ outletId: outlet ?? mine?.outlets?.[0]?.id });
              setOpen(true);
            }}
          >
            <Plus /> บันทึกของเสีย
          </Button>
        )}
      </div>

      {showCost && (
        <Card>
          <CardContent className="p-5 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">
              มูลค่าความเสียหายรวม ({fmt(rows.length)} รายการ
              {outlet ? " · สาขาที่เลือก" : " · ทั้งหมด"})
            </span>
            <span className="text-2xl font-semibold num tracking-tight text-destructive">
              {bath(totalCost)}
            </span>
          </CardContent>
        </Card>
      )}

      <Card>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
          <div className="text-sm font-semibold">ประวัติของเสีย</div>
          {rows.length > 0 && (
            <SearchInput
              value={search.q}
              onChange={search.setQ}
              placeholder="ค้นหาสาขา/รายการ/เหตุผล…"
              className="w-60"
            />
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>เวลา</TableHead>
              <TableHead>สาขา</TableHead>
              <TableHead>รายการ</TableHead>
              <TableHead>ล็อต</TableHead>
              <TableHead className="text-right">จำนวน</TableHead>
              {showCost && (
                <TableHead className="text-right">มูลค่าเสียหาย</TableHead>
              )}
              <TableHead>เหตุผล</TableHead>
              <TableHead>ผู้บันทึก</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((r: any) => (
              <TableRow key={r.id}>
                <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                  {dt(r.createdAt)}
                </TableCell>
                <TableCell>{r.outlet}</TableCell>
                <TableCell className="font-medium">{r.name}</TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">
                  {r.lotCode ?? "หลายล็อต"}
                </TableCell>
                <TableCell className="text-right num">{fmt(r.qty)}</TableCell>
                {showCost && (
                  <TableCell className="text-right num text-destructive">
                    {bath(r.cost)}
                  </TableCell>
                )}
                <TableCell className="text-muted-foreground text-xs">
                  {r.reason ?? "—"}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {r.recordedBy ?? "—"}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-10"
                >
                  <Trash2 className="mx-auto mb-2 h-6 w-6 opacity-40" />
                  ยังไม่มีบันทึกของเสีย
                </TableCell>
              </TableRow>
            )}
            {rows.length > 0 && search.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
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
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>บันทึกของเสีย</DialogTitle>
            <DialogDescription>
              เลือกสินค้าที่เสีย — ไม่เลือกล็อต ระบบจะหักจากล็อตหมดอายุก่อน (FEFO) ให้อัตโนมัติ
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {mine?.global && (
              <div>
                <label className="text-sm font-medium">สาขา</label>
                <Select
                  value={form.outletId ?? ""}
                  onValueChange={(v) =>
                    setForm({ ...form, outletId: v, lotId: undefined })
                  }
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="เลือกสาขา" />
                  </SelectTrigger>
                  <SelectContent>
                    {(mine?.outlets ?? []).map((o: any) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <label className="text-sm font-medium">สินค้า</label>
              <Select
                value={form.productId ?? ""}
                onValueChange={(v) =>
                  setForm({ ...form, productId: v, lotId: undefined })
                }
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="เลือกสินค้า" />
                </SelectTrigger>
                <SelectContent>
                  {(products ?? []).map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">ล็อต (ไม่บังคับ)</label>
                <Select
                  value={form.lotId ?? "auto"}
                  onValueChange={(v) =>
                    setForm({ ...form, lotId: v === "auto" ? undefined : v })
                  }
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">อัตโนมัติ (FEFO)</SelectItem>
                    {(lotOptions ?? []).map((l: any) => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.lotCode} · เหลือ {fmt(l.qty, 0)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium">จำนวน</label>
                <Input
                  type="number"
                  className="mt-1"
                  value={form.qty ?? ""}
                  onChange={(e) => setForm({ ...form, qty: e.target.value })}
                />
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">เหตุผล</label>
              <Select
                value={form.reason ?? ""}
                onValueChange={(v) => setForm({ ...form, reason: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="เลือกเหตุผล" />
                </SelectTrigger>
                <SelectContent>
                  {REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button
              onClick={() => create.mutate()}
              disabled={
                create.isPending ||
                !form.reason ||
                !form.productId ||
                !(Number(form.qty) > 0) ||
                !wasteOutlet
              }
            >
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
