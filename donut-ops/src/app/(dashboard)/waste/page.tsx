"use client";
import { useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import { useOutlet } from "@/hooks/useOutlet";
import { hasPerm } from "@/lib/rbac";
import { bath, dt, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";

const REASONS = [
  "หมดอายุ",
  "ผลิตเกินความต้องการ",
  "เสียหายระหว่างขนส่ง",
  "คุณภาพไม่ผ่าน",
  "อื่นๆ",
];

export default function WastePage() {
  const outlet = useOutlet();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite = hasPerm(perms, "waste.write");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ itemType: "PRODUCT" });

  const { data: list } = useQuery({
    queryKey: ["waste", outlet],
    queryFn: () => api(`/waste${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: products } = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
    enabled: canWrite,
  });
  const { data: ingredients } = useQuery({
    queryKey: ["ingredients"],
    queryFn: () => api("/ingredients"),
    enabled: canWrite,
  });
  const { data: mine } = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
    enabled: canWrite,
  });

  const rows = (list ?? []) as any[];
  const pg = usePagination(rows, 12);
  const totalCost = rows.reduce((s, r) => s + r.cost, 0);

  const create = useMutation({
    mutationFn: () =>
      api("/waste", {
        method: "POST",
        body: JSON.stringify({
          outletId: form.outletId || outlet,
          itemType: form.itemType,
          productId: form.itemType === "PRODUCT" ? form.itemId : undefined,
          ingredientId:
            form.itemType === "INGREDIENT" ? form.itemId : undefined,
          qty: Number(form.qty),
          reason: form.reason || undefined,
        }),
      }),
    onSuccess: (r: any) => {
      toast.success(`บันทึกของเสียแล้ว — มูลค่าความเสียหาย ${bath(r.cost)}`);
      setOpen(false);
      setForm({ itemType: "PRODUCT" });
      qc.invalidateQueries({ queryKey: ["waste"] });
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["summary"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const itemOptions =
    form.itemType === "PRODUCT" ? (products ?? []) : (ingredients ?? []);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <Trash2 className="h-5 w-5" /> ของเสีย (Waste)
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            บันทึกของเสีย/หมดอายุ — ตัดสต๊อกอัตโนมัติ และเข้า KPI Waste rate
            (หัวใจของ “สดใหม่ ไม่ค้างคืน”)
          </p>
        </div>
        {canWrite && (
          <Button
            onClick={() => {
              setForm({
                itemType: "PRODUCT",
                outletId: outlet ?? mine?.outlets?.[0]?.id,
              });
              setOpen(true);
            }}
          >
            <Plus /> บันทึกของเสีย
          </Button>
        )}
      </div>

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

      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>เวลา</TableHead>
              <TableHead>สาขา</TableHead>
              <TableHead>รายการ</TableHead>
              <TableHead>ประเภท</TableHead>
              <TableHead className="text-right">จำนวน</TableHead>
              <TableHead className="text-right">มูลค่าเสียหาย</TableHead>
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
                <TableCell>
                  <Badge variant="muted">
                    {r.itemType === "PRODUCT" ? "สินค้า" : "วัตถุดิบ"}
                  </Badge>
                </TableCell>
                <TableCell className="text-right num">{fmt(r.qty)}</TableCell>
                <TableCell className="text-right num text-destructive">
                  {bath(r.cost)}
                </TableCell>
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
              เลือกสินค้า/วัตถุดิบที่เสีย — ระบบตัดสต๊อกและคิดมูลค่าเสียหายให้อัตโนมัติ
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {mine?.global && (
              <div>
                <label className="text-sm font-medium">สาขา</label>
                <Select
                  value={form.outletId ?? ""}
                  onValueChange={(v) => setForm({ ...form, outletId: v })}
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
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">ประเภท</label>
                <Select
                  value={form.itemType}
                  onValueChange={(v) =>
                    setForm({ ...form, itemType: v, itemId: undefined })
                  }
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="PRODUCT">สินค้า (โดนัท)</SelectItem>
                    <SelectItem value="INGREDIENT">วัตถุดิบ</SelectItem>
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
              <label className="text-sm font-medium">รายการ</label>
              <Select
                value={form.itemId ?? ""}
                onValueChange={(v) => setForm({ ...form, itemId: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="เลือกรายการ" />
                </SelectTrigger>
                <SelectContent>
                  {itemOptions.map((p: any) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                !form.itemId ||
                !(Number(form.qty) > 0) ||
                !(form.outletId || outlet)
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
