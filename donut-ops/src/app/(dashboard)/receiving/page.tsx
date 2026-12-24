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
import { Plus, PackageCheck, Trash2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { hasPerm } from "@/lib/rbac";
import { bath, dt, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";
import { SearchInput, useSearch } from "@/components/Search";

const ST: Record<string, { v: any; t: string }> = {
  DRAFT: { v: "muted", t: "ร่าง" },
  APPROVED: { v: "warning", t: "อนุมัติแล้ว รอรับ" },
  RECEIVED: { v: "success", t: "รับเข้าแล้ว" },
  CANCELLED: { v: "destructive", t: "ยกเลิก" },
};

export default function ReceivingPage() {
  const outlet = useOutlet();
  const doc = useSearchParams().get("doc");
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite = hasPerm(perms, "purchase.write");
  const canApprove = hasPerm(perms, "purchase.approve");
  const canReceive = hasPerm(perms, "purchase.receive");

  const [createOpen, setCreateOpen] = useState(false);
  const [recvFor, setRecvFor] = useState<any>(null);
  const [recvRows, setRecvRows] = useState<any[]>([]);
  const [form, setForm] = useState<any>({ supplierId: "", items: [] });

  const posQueryState = useQuery({
    queryKey: ["po", outlet],
    queryFn: () =>
      api(`/purchase-orders${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: pos } = posQueryState;
  const suppliersQueryState = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api("/suppliers"),
    enabled: canWrite,
  });
  const { data: suppliers } = suppliersQueryState;
  const productsQueryState = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
    enabled: canWrite,
  });
  const { data: products } = productsQueryState;
  const mineQueryState = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
  });
  const { data: mine } = mineQueryState;
  const dcId =
    outlet ??
    (mine?.outlets ?? []).find((o: any) => o.type === "DISTRIBUTION_CENTER")
      ?.id;

  const rows = (pos ?? []) as any[];
  const search = useSearch(doc ? rows.filter((r) => r.code === doc) : rows);
  const pg = usePagination(search.rows, 10, search.q);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["po"] });
    qc.invalidateQueries({ queryKey: ["stock"] });
    qc.invalidateQueries({ queryKey: ["lots"] });
  };

  const approve = useMutation({
    mutationFn: (id: string) =>
      api(`/purchase-orders/${id}/approve`, { method: "PATCH" }),
    onSuccess: () => {
      toast.success("อนุมัติใบสั่งซื้อเรียบร้อย", {
        description: "สถานะเป็น “อนุมัติแล้ว รอรับ” พร้อมรับเข้าคลัง",
      });
      invalidate();
    },
    onError: (e: any) => toast.error(e.message),
  });
  const cancel = useMutation({
    mutationFn: (id: string) =>
      api(`/purchase-orders/${id}`, { method: "PATCH" }),
    onSuccess: () => {
      toast.success("ยกเลิกใบสั่งซื้อแล้ว");
      invalidate();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const openReceive = async (po: any) => {
    const detail = await api(`/purchase-orders/${po.id}`);
    setRecvFor(detail);
    setRecvRows(
      (detail.items ?? []).map((i: any) => ({
        itemId: i.id,
        name: i.product?.name,
        qty: i.qty,
        lotCode: "",
        expiryDate: "",
        qtyReceived: i.qty,
      })),
    );
  };

  const receive = useMutation({
    mutationFn: () =>
      api(`/purchase-orders/${recvFor.id}/receive`, {
        method: "POST",
        body: JSON.stringify({
          items: recvRows.map((r) => ({
            itemId: r.itemId,
            lotCode: r.lotCode,
            expiryDate: r.expiryDate,
            qtyReceived: Number(r.qtyReceived),
          })),
        }),
      }),
    onSuccess: () => {
      toast.success("รับเข้าคลังเรียบร้อย", {
        description: "สร้างล็อตสินค้าพร้อมวันหมดอายุแล้ว",
      });
      setRecvFor(null);
      invalidate();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const create = useMutation({
    mutationFn: () =>
      api("/purchase-orders", {
        method: "POST",
        body: JSON.stringify({
          supplierId: form.supplierId,
          outletId: dcId,
          items: form.items
            .filter((i: any) => i.productId && Number(i.qty) > 0)
            .map((i: any) => ({
              productId: i.productId,
              qty: Number(i.qty),
              unitCost:
                i.unitCost == null || i.unitCost === ""
                  ? undefined
                  : Number(i.unitCost),
            })),
        }),
      }),
    onSuccess: () => {
      toast.success("สร้างใบสั่งซื้อแล้ว");
      setCreateOpen(false);
      setForm({ supplierId: "", items: [] });
      invalidate();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const failure = queryFailure([
    posQueryState,
    suppliersQueryState,
    productsQueryState,
    mineQueryState,
  ]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          {doc && (
            <a className="text-primary underline" href="/receiving">
              ดูทั้งหมด
            </a>
          )}
          <p className="text-sm text-muted-foreground mt-1">
            จัดซื้อสินค้าสำเร็จจากซัพพลายเออร์ → อนุมัติ → รับเข้าเป็นล็อต (เลขล็อต + วันหมดอายุ)
          </p>
        </div>
        {canWrite && dcId && (
          <Button
            onClick={() => {
              setForm({ supplierId: "", items: [{ productId: "", qty: 1 }] });
              setCreateOpen(true);
            }}
          >
            <Plus /> สร้างใบสั่งซื้อ
          </Button>
        )}
      </div>

      <Card>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
          <div className="text-sm font-semibold">ใบสั่งซื้อ (PO)</div>
          {rows.length > 0 && (
            <SearchInput
              value={search.q}
              onChange={search.setQ}
              placeholder="ค้นหาเลขที่/ซัพพลายเออร์/คลัง…"
              className="w-60"
            />
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>เลขที่</TableHead>
              <TableHead>ซัพพลายเออร์</TableHead>
              <TableHead>คลัง</TableHead>
              <TableHead className="text-right">มูลค่า</TableHead>
              <TableHead>สถานะ</TableHead>
              <TableHead>สร้างเมื่อ</TableHead>
              <TableHead className="text-right">ดำเนินการ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((r: any) => (
              <TableRow key={r.id}>
                <TableCell className="font-mono text-xs">{r.code}</TableCell>
                <TableCell className="font-medium">{r.supplier}</TableCell>
                <TableCell className="text-muted-foreground">
                  {r.outlet}
                </TableCell>
                <TableCell className="text-right num">
                  {bath(r.totalCost)}
                </TableCell>
                <TableCell>
                  <Badge variant={ST[r.status]?.v}>{ST[r.status]?.t}</Badge>
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {dt(r.createdAt)}
                </TableCell>
                <TableCell className="text-right space-x-1">
                  {r.status === "DRAFT" && canApprove && r.canApprove && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        const ok = await confirm({
                          title: "อนุมัติใบสั่งซื้อนี้?",
                          description:
                            "สถานะจะเปลี่ยนเป็น “อนุมัติแล้ว รอรับ” และพร้อมรับเข้าคลัง",
                          confirmText: "อนุมัติ",
                        });
                        if (ok) approve.mutate(r.id);
                      }}
                      disabled={approve.isPending}
                    >
                      อนุมัติ
                    </Button>
                  )}
                  {r.status === "APPROVED" && canReceive && (
                    <Button size="sm" onClick={() => openReceive(r)}>
                      รับเข้า
                    </Button>
                  )}
                  {r.status === "DRAFT" && canWrite && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        const ok = await confirm({
                          title: "ยกเลิกใบสั่งซื้อนี้?",
                          description: "ใบสั่งซื้อร่างนี้จะถูกยกเลิกและย้อนกลับไม่ได้",
                          confirmText: "ยกเลิกใบสั่งซื้อ",
                          destructive: true,
                        });
                        if (ok) cancel.mutate(r.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-center text-muted-foreground py-8"
                >
                  ยังไม่มีใบสั่งซื้อ
                </TableCell>
              </TableRow>
            )}
            {rows.length > 0 && search.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={7}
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

      {/* สร้าง PO */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>สร้างใบสั่งซื้อ (สินค้าสำเร็จ)</DialogTitle>
            <DialogDescription>
              กรอกราคาซื้อต่อหน่วย หรือเว้นว่างเพื่อใช้ราคาซัพพลายเออร์หรือราคาทุนอ้างอิง
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">ซัพพลายเออร์</label>
              <Select
                value={form.supplierId}
                onValueChange={(v) => setForm({ ...form, supplierId: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="เลือกซัพพลายเออร์" />
                </SelectTrigger>
                <SelectContent>
                  {((suppliers ?? []) as any[]).map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {form.items.map((it: any, idx: number) => (
              <div
                key={idx}
                className="grid grid-cols-[1fr_40px] sm:grid-cols-[minmax(0,1fr)_64px_100px_40px] gap-2 items-center"
              >
                <Select
                  value={it.productId}
                  onValueChange={(v) => {
                    const items = [...form.items];
                    items[idx] = { ...it, productId: v, unitCost: "" };
                    setForm({ ...form, items });
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="เลือกสินค้า" />
                  </SelectTrigger>
                  <SelectContent>
                    {((products ?? []) as any[]).map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  aria-label="จำนวน"
                  value={it.qty}
                  onChange={(e) => {
                    const items = [...form.items];
                    items[idx] = { ...it, qty: e.target.value };
                    setForm({ ...form, items });
                  }}
                />
                <Input
                  aria-label="ราคาซื้อต่อหน่วย"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="ราคาอัตโนมัติ"
                  value={it.unitCost ?? ""}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      items: form.items.map((row: any, i: number) =>
                        i === idx ? { ...row, unitCost: e.target.value } : row,
                      ),
                    })
                  }
                />
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setForm({
                      ...form,
                      items: form.items.filter(
                        (_: any, i: number) => i !== idx,
                      ),
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                setForm({
                  ...form,
                  items: [...form.items, { productId: "", qty: 1 }],
                })
              }
            >
              <Plus /> เพิ่มรายการ
            </Button>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>
              ยกเลิก
            </Button>
            <Button
              onClick={() => create.mutate()}
              disabled={
                create.isPending ||
                !form.supplierId ||
                !form.items.some((i: any) => i.productId && Number(i.qty) > 0)
              }
            >
              สร้างใบสั่งซื้อ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* รับเข้าเป็น lot */}
      <Dialog open={!!recvFor} onOpenChange={(o) => !o && setRecvFor(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>รับเข้าคลัง: {recvFor?.code}</DialogTitle>
            <DialogDescription>
              ระบุเลขล็อตและวันหมดอายุของสินค้าที่มาจริง — วันหมดอายุต้องเป็นวันในอนาคต
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 max-h-[50vh] overflow-y-auto">
            {recvRows.map((r, idx) => (
              <div key={r.itemId} className="rounded-lg border p-3 space-y-2">
                <div className="text-sm font-medium">
                  {r.name}{" "}
                  <span className="text-muted-foreground">
                    · สั่ง {fmt(r.qty, 0)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div>
                    <label className="text-xs text-muted-foreground">
                      เลขล็อต
                    </label>
                    <Input
                      value={r.lotCode}
                      onChange={(e) => {
                        const rows2 = [...recvRows];
                        rows2[idx] = { ...r, lotCode: e.target.value };
                        setRecvRows(rows2);
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">
                      วันหมดอายุ
                    </label>
                    <Input
                      type="date"
                      value={r.expiryDate}
                      onChange={(e) => {
                        const rows2 = [...recvRows];
                        rows2[idx] = { ...r, expiryDate: e.target.value };
                        setRecvRows(rows2);
                      }}
                    />
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground">
                      รับจริง
                    </label>
                    <Input
                      type="number"
                      value={r.qtyReceived}
                      onChange={(e) => {
                        const rows2 = [...recvRows];
                        rows2[idx] = { ...r, qtyReceived: e.target.value };
                        setRecvRows(rows2);
                      }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRecvFor(null)}>
              ยกเลิก
            </Button>
            <Button
              onClick={() => receive.mutate()}
              disabled={
                receive.isPending ||
                recvRows.some(
                  (r) =>
                    !r.lotCode || !r.expiryDate || !(Number(r.qtyReceived) > 0),
                )
              }
            >
              รับเข้าคลัง
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
