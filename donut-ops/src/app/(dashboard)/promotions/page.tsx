"use client";
import { queryFailure } from "@/components/QueryStatus";
import { PageHeader } from "@/components/PageHeader";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Plus, Trash2, Tag } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { bath } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";

const TYPES = [
  { v: "BUY_X_GET_Y", t: "ซื้อ X แถม Y" },
  { v: "PERCENT_OFF", t: "ลดเป็น %" },
  { v: "SET_PRICE", t: "ราคาเหมา (set)" },
];
const SCOPES = [
  { v: "ALL", t: "ทุกสินค้า" },
  { v: "CATEGORY", t: "ตามหมวด" },
  { v: "PRODUCT", t: "ตามสินค้า" },
];
const typeName: Record<string, string> = {
  BUY_X_GET_Y: "ซื้อ X แถม Y",
  PERCENT_OFF: "ลด %",
  SET_PRICE: "ราคาเหมา",
};
const scopeName: Record<string, string> = {
  ALL: "ทุกสินค้า",
  CATEGORY: "ตามหมวด",
  PRODUCT: "ตามสินค้า",
};

type Promotion = {
  id: string;
  name: string;
  active: boolean;
  type: string;
  scope: string;
  scopeId?: string;
  buyQty?: number;
  getQty?: number;
  percent?: number | string;
  bundlePrice?: number | string;
  validFrom?: string | null;
  validTo?: string | null;
};
function schedule(value?: string | null) {
  return value
    ? new Date(value).toLocaleString("th-TH", {
        timeZone: "Asia/Bangkok",
        dateStyle: "short",
        timeStyle: "short",
      })
    : "ไม่จำกัด";
}
function detail(p: Promotion) {
  if (p.type === "BUY_X_GET_Y")
    return `ซื้อ ${p.buyQty ?? 0} แถม ${p.getQty ?? 0}`;
  if (p.type === "PERCENT_OFF") return `ลด ${p.percent ?? 0}%`;
  if (p.type === "SET_PRICE")
    return `ราคาเหมา ${bath(Number(p.bundlePrice ?? 0))}`;
  return "—";
}

export default function PromotionsPage() {
  const { data: session } = useSession();
  const perms = session?.user.permissions ?? [];
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Partial<Promotion>>({
    type: "BUY_X_GET_Y",
    scope: "ALL",
    active: true,
  });
  const listQueryState = useQuery({
    queryKey: ["promotions"],
    queryFn: () => api<Promotion[]>("/promotions"),
  });
  const { data: list, isLoading } = listQueryState;
  const catsQueryState = useQuery({
    queryKey: ["categories"],
    queryFn: () => api("/categories"),
    enabled: open && form.scope === "CATEGORY",
  });
  const { data: cats } = catsQueryState;
  const prodsQueryState = useQuery({
    queryKey: ["products-mini"],
    queryFn: () => api("/products"),
    enabled: open && form.scope === "PRODUCT",
  });
  const { data: prods } = prodsQueryState;

  const create = useMutation({
    mutationFn: () =>
      api("/promotions", {
        method: "POST",
        body: JSON.stringify({
          ...form,
          validFrom: form.validFrom ? form.validFrom + ":00+07:00" : null,
          validTo: form.validTo ? form.validTo + ":00+07:00" : null,
        }),
      }),
    onSuccess: () => {
      toast.success("สร้างโปรโมชั่นแล้ว");
      setOpen(false);
      setForm({ type: "BUY_X_GET_Y", scope: "ALL", active: true });
      qc.invalidateQueries({ queryKey: ["promotions"] });
    },
    onError: (e: any) => toast.error(e.message),
  });
  const toggle = useMutation({
    mutationFn: (p: Promotion) =>
      api(`/promotions/${p.id}`, {
        method: "PUT",
        body: JSON.stringify({ active: !p.active }),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["promotions"] }),
    onError: (e: any) => toast.error(e.message),
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`/promotions/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("ลบแล้ว");
      qc.invalidateQueries({ queryKey: ["promotions"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const pg = usePagination(list ?? [], 10);
  if (!perms.includes("master.write")) return <p>ไม่มีสิทธิ์จัดการโปรโมชั่น</p>;

  const failure = queryFailure([
    listQueryState,
    catsQueryState,
    prodsQueryState,
  ]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          <p className="text-sm text-muted-foreground mt-1">
            กฎส่วนลด/โปร (ซื้อ X แถม Y, ลด %, ราคาเหมา) ที่ POS ใช้คำนวณอัตโนมัติ
          </p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus /> โปรโมชั่นใหม่
        </Button>
      </div>
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ชื่อ</TableHead>
              <TableHead>ประเภท</TableHead>
              <TableHead>ขอบเขต</TableHead>
              <TableHead>รายละเอียด</TableHead>
              <TableHead className="text-center">ใช้งาน</TableHead>
              <TableHead className="text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((p: Promotion) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">
                  {p.name}
                  {(p.validFrom || p.validTo) && (
                    <div className="text-xs font-normal text-muted-foreground">
                      {schedule(p.validFrom)} – {schedule(p.validTo)} (ไทย)
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary">{typeName[p.type]}</Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {scopeName[p.scope]}
                </TableCell>
                <TableCell className="num">{detail(p)}</TableCell>
                <TableCell className="text-center">
                  <Switch
                    checked={!!p.active}
                    onCheckedChange={async () => {
                      const ok = await confirm({
                        title: p.active
                          ? `ปิดใช้งานโปรโมชั่น “${p.name}”?`
                          : `เปิดใช้งานโปรโมชั่น “${p.name}”?`,
                        description: p.active
                          ? "POS จะหยุดใช้ส่วนลด/โปรนี้ทันที"
                          : "POS จะเริ่มคำนวณโปรนี้กับยอดขายทันที",
                        confirmText: p.active ? "ปิดใช้งาน" : "เปิดใช้งาน",
                        destructive: !!p.active,
                      });
                      if (ok) toggle.mutate(p);
                    }}
                  />
                </TableCell>
                <TableCell className="text-right">
                  {perms.includes("master.delete") && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={async () => {
                        const ok = await confirm({
                          title: `ลบโปรโมชั่น “${p.name}”?`,
                          description: "โปรโมชั่นนี้จะถูกลบและย้อนกลับไม่ได้",
                          confirmText: "ลบ",
                          destructive: true,
                        });
                        if (ok) del.mutate(p.id);
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {!isLoading && (list ?? []).length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center text-muted-foreground py-8"
                >
                  ยังไม่มีโปรโมชั่น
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
          unit="โปรโมชั่น"
        />
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>โปรโมชั่นใหม่</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">ชื่อ</label>
              <Input
                className="mt-1"
                value={form.name ?? ""}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="เช่น ซื้อ 10 แถม 1 (โดนัท)"
              />
            </div>
            <div>
              <label className="text-sm font-medium">ประเภท</label>
              <Select
                value={form.type}
                onValueChange={(v) => setForm({ ...form, type: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TYPES.map((t) => (
                    <SelectItem key={t.v} value={t.v}>
                      {t.t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">ขอบเขต</label>
              <Select
                value={form.scope}
                onValueChange={(v) =>
                  setForm({ ...form, scope: v, scopeId: undefined })
                }
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SCOPES.map((s) => (
                    <SelectItem key={s.v} value={s.v}>
                      {s.t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {form.scope === "CATEGORY" && (
              <div>
                <label className="text-sm font-medium">หมวด</label>
                <Select
                  value={form.scopeId}
                  onValueChange={(v) => setForm({ ...form, scopeId: v })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="เลือกหมวด" />
                  </SelectTrigger>
                  <SelectContent>
                    {(cats ?? []).map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {form.scope === "PRODUCT" && (
              <div>
                <label className="text-sm font-medium">สินค้า</label>
                <Select
                  value={form.scopeId}
                  onValueChange={(v) => setForm({ ...form, scopeId: v })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="เลือกสินค้า" />
                  </SelectTrigger>
                  <SelectContent>
                    {(prods ?? []).map((c: any) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            {form.type === "BUY_X_GET_Y" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-sm font-medium">ซื้อ (ชิ้น)</label>
                  <Input
                    type="number"
                    className="mt-1"
                    value={form.buyQty ?? ""}
                    onChange={(e) =>
                      setForm({ ...form, buyQty: Number(e.target.value) })
                    }
                  />
                </div>
                <div>
                  <label className="text-sm font-medium">แถม (ชิ้น)</label>
                  <Input
                    type="number"
                    className="mt-1"
                    value={form.getQty ?? ""}
                    onChange={(e) =>
                      setForm({ ...form, getQty: Number(e.target.value) })
                    }
                  />
                </div>
              </div>
            )}
            {form.type === "PERCENT_OFF" && (
              <div>
                <label className="text-sm font-medium">ลดกี่ %</label>
                <Input
                  type="number"
                  className="mt-1"
                  value={form.percent ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, percent: Number(e.target.value) })
                  }
                />
              </div>
            )}
            {form.type === "SET_PRICE" && (
              <div>
                <label className="text-sm font-medium">ราคาเหมา (฿)</label>
                <Input
                  type="number"
                  className="mt-1"
                  value={form.bundlePrice ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, bundlePrice: Number(e.target.value) })
                  }
                />
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              {(["validFrom", "validTo"] as const).map((key) => (
                <label key={key} className="min-w-0 text-sm">
                  {key === "validFrom" ? "เริ่ม" : "สิ้นสุด"} (เวลาไทย)
                  <Input
                    type="datetime-local"
                    value={form[key] ?? ""}
                    onChange={(e) =>
                      setForm({ ...form, [key]: e.target.value })
                    }
                  />
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              เว้นว่างได้ ส่วนลดจะหยุดเมื่อถึงเวลาสิ้นสุด
            </p>
            <label className="flex items-center gap-2 text-sm pt-1">
              <Switch
                checked={!!form.active}
                onCheckedChange={(v) => setForm({ ...form, active: v })}
              />{" "}
              เปิดใช้งาน
            </label>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button
              onClick={() => create.mutate()}
              disabled={create.isPending || !form.name}
            >
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
