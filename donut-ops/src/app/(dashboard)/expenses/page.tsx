"use client";
import { queryFailure } from "@/components/QueryStatus";
import { PageHeader } from "@/components/PageHeader";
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
import { Plus, Receipt, Download } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet, useViewScope } from "@/hooks/useOutlet";
import { scopeParams } from "@/lib/outletStore";
import { hasPerm } from "@/lib/rbac";
import { bath, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { SearchInput, useSearch } from "@/components/Search";

const CATEGORIES = [
  "ค่าเช่า",
  "ค่าน้ำ/ค่าไฟ",
  "ค่าแรง",
  "ขนส่ง",
  "การตลาด",
  "ซ่อมบำรุง",
  "อื่นๆ",
];

export default function ExpensesPage() {
  const outlet = useOutlet();
  const viewScope = useViewScope();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite = hasPerm(perms, "expense.write");
  const canExport = hasPerm(perms, "report.export");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({});
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const params = scopeParams(viewScope);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const qs = params.toString();

  const listQueryState = useQuery({
    queryKey: ["expenses", qs],
    queryFn: () => api(`/expenses${qs ? `?${qs}` : ""}`),
  });
  const { data: list } = listQueryState;
  const mineQueryState = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
    enabled: canWrite,
  });
  const { data: mine } = mineQueryState;

  const rows = (list ?? []) as any[];
  const search = useSearch(rows);
  const pg = usePagination(search.rows, 12, search.q);
  const total = rows.reduce((s, r) => s + r.amount, 0);

  const create = useMutation({
    mutationFn: () =>
      api("/expenses", {
        method: "POST",
        body: JSON.stringify({
          outletId: form.outletId || outlet,
          category: form.category,
          amount: Number(form.amount),
          note: form.note || undefined,
          date: form.date || undefined,
        }),
      }),
    onSuccess: () => {
      toast.success("บันทึกรายจ่ายแล้ว — เข้า P&L อัตโนมัติ");
      setOpen(false);
      setForm({});
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["summary"] });
      qc.invalidateQueries({ queryKey: ["finance"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const exportReport = async () => {
    try {
      const res = await fetch("/api/v1/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(scopeParams(viewScope)),
          from: from ? from + "T00:00:00+07:00" : undefined,
          to: to ? to + "T23:59:59.999+07:00" : undefined,
        }),
      });
      if (!res.ok) throw new Error("ส่งออกรายงานไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `branchflow-report-${Date.now()}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("ดาวน์โหลดไฟล์ Excel เรียบร้อยแล้ว", {
        description: "เปิดไฟล์ได้จากโฟลเดอร์ดาวน์โหลดของคุณ",
      });
    } catch (e: any) {
      toast.error(e.message);
    }
  };

  const failure = queryFailure([listQueryState, mineQueryState]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          <p className="text-sm text-muted-foreground mt-1">
            บันทึกค่าใช้จ่ายรายสาขา — ตัวเลขนี้ถูกหักในกำไรดำเนินงาน (P&amp;L)
            ของภาพรวมผู้บริหารอัตโนมัติ
          </p>
        </div>
        <div className="flex gap-2">
          {canExport && (
            <Button variant="outline" onClick={exportReport}>
              <Download /> ส่งออก Excel
            </Button>
          )}
          {canWrite && (
            <Button
              onClick={() => {
                setForm({ outletId: outlet ?? mine?.outlets?.[0]?.id });
                setOpen(true);
              }}
            >
              <Plus /> บันทึกรายจ่าย
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardContent className="p-5 flex items-center justify-between">
          <span className="text-sm text-muted-foreground">
            รวมรายจ่าย ({fmt(rows.length)} รายการ
            {outlet ? " · สาขาที่เลือก" : " · ทั้งเครือข่าย"})
          </span>
          <span className="text-2xl font-semibold num tracking-tight">
            {bath(total)}
          </span>
        </CardContent>
      </Card>

      <Card>
        <div className="flex items-center justify-between gap-3 border-b px-5 py-3 flex-wrap">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-sm font-semibold mr-2">รายการรายจ่าย</div>
            <Input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="ตั้งแต่วันที่"
            />
            <span className="text-xs text-muted-foreground">ถึง</span>
            <Input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              className="h-8 w-36 text-xs"
              aria-label="ถึงวันที่"
            />
            {(from || to) && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFrom("");
                  setTo("");
                }}
              >
                ล้างวันที่
              </Button>
            )}
          </div>
          {rows.length > 0 && (
            <SearchInput
              value={search.q}
              onChange={search.setQ}
              placeholder="ค้นหาสาขา/หมวด/หมายเหตุ…"
              className="w-60"
            />
          )}
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>วันที่</TableHead>
              <TableHead>สาขา</TableHead>
              <TableHead>หมวด</TableHead>
              <TableHead className="text-right">จำนวนเงิน</TableHead>
              <TableHead>หมายเหตุ</TableHead>
              <TableHead>ผู้บันทึก</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((r: any) => (
              <TableRow key={r.id}>
                <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                  {r.date}
                </TableCell>
                <TableCell>{r.outlet}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{r.category}</Badge>
                </TableCell>
                <TableCell className="text-right num font-medium">
                  {bath(r.amount)}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {r.note ?? "—"}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {r.recordedBy ?? "—"}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
                  className="text-center text-muted-foreground py-10"
                >
                  <Receipt className="mx-auto mb-2 h-6 w-6 opacity-40" />
                  ยังไม่มีรายจ่าย
                </TableCell>
              </TableRow>
            )}
            {rows.length > 0 && search.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={6}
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
            <DialogTitle>บันทึกรายจ่าย</DialogTitle>
            <DialogDescription>
              เลือกสาขาและหมวดค่าใช้จ่าย — ระบบหักในกำไรดำเนินงานทันที
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">หมวด</label>
                <Select
                  value={form.category ?? ""}
                  onValueChange={(v) => setForm({ ...form, category: v })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="เลือกหมวด" />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium">จำนวนเงิน (บาท)</label>
                <Input
                  type="number"
                  className="mt-1"
                  value={form.amount ?? ""}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">วันที่</label>
                <Input
                  type="date"
                  className="mt-1"
                  value={form.date ?? ""}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </div>
              <div>
                <label className="text-sm font-medium">
                  เหตุผลรายจ่าย (จำเป็น)
                </label>
                <Input
                  className="mt-1"
                  value={form.note ?? ""}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
              </div>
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
                !form.outletId ||
                !form.category ||
                !form.note?.trim() ||
                !(Number(form.amount) > 0)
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
