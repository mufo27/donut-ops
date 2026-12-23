"use client";
import { useQueryStatus } from "@/components/QueryStatus";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Plus, Pencil, Trash2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";
import { SearchInput, useSearch } from "@/components/Search";

export type Field = {
  name: string;
  label: string;
  type?: "date" | "text" | "number" | "select" | "textarea";
  options?: { value: string; label: string }[];
  required?: boolean;
};
export type Col = {
  header: string;
  cell: (r: any) => React.ReactNode;
  className?: string;
};

export default function CrudTable({
  apiBase,
  columns,
  fields,
  canWrite = true,
  canDelete = true,
  title,
  addLabel = "เพิ่ม",
}: {
  apiBase: string;
  columns: Col[];
  fields: Field[];
  canWrite?: boolean;
  canDelete?: boolean;
  title?: string;
  addLabel?: string;
}) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const dataQuery = useQuery({
    queryKey: [apiBase],
    queryFn: () => api("/" + apiBase),
  });
  const { data, isLoading } = dataQuery;
  const search = useSearch((data ?? []) as any[]);
  const pg = usePagination(search.rows, 10, search.q);
  const totalRows = (data ?? []).length;

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: [apiBase] });
    qc.invalidateQueries({ queryKey: ["summary"] });
  };
  const save = useMutation({
    mutationFn: (v: any) =>
      editing
        ? api(`/${apiBase}/${editing.id}`, {
            method: "PUT",
            body: JSON.stringify(v),
          })
        : api(`/${apiBase}`, { method: "POST", body: JSON.stringify(v) }),
    onSuccess: () => {
      toast.success(
        editing
          ? `แก้ไข${title ?? "ข้อมูล"}เรียบร้อย`
          : `เพิ่ม${title ?? "ข้อมูล"}ใหม่เรียบร้อย`,
      );
      setOpen(false);
      invalidate();
    },
    onError: (e: any) =>
      toast.error(
        `บันทึกไม่สำเร็จ — ${e.message || "กรุณาลองใหม่หรือตรวจสอบข้อมูลที่กรอก"}`,
      ),
  });
  const del = useMutation({
    mutationFn: (id: string) => api(`/${apiBase}/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("ลบข้อมูลเรียบร้อย");
      invalidate();
    },
    onError: (e: any) =>
      toast.error(
        `ลบไม่สำเร็จ — ${e.message || "รายการนี้กำลังถูกใช้งานอยู่ กรุณาตรวจสอบก่อนลบ"}`,
      ),
  });

  function openModal(rec?: any) {
    setEditing(rec ?? null);
    const v: any = {};
    if (rec)
      for (const f of fields)
        v[f.name] =
          f.type === "date"
            ? (rec[f.name]?.slice(0, 10) ?? "")
            : (rec[f.name] ?? "");
    setForm(v);
    setOpen(true);
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    save.mutate(form);
  }

  const renderField = (f: Field) => {
    if (f.type === "select")
      return (
        <Select
          value={form[f.name] ?? ""}
          onValueChange={(v) => setForm({ ...form, [f.name]: v })}
        >
          <SelectTrigger>
            <SelectValue placeholder="เลือก..." />
          </SelectTrigger>
          <SelectContent>
            {(f.options ?? []).map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    if (f.type === "textarea")
      return (
        <Input
          value={form[f.name] ?? ""}
          onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
        />
      );
    return (
      <Input
        type={
          f.type === "date" ? "date" : f.type === "number" ? "number" : "text"
        }
        value={form[f.name] ?? ""}
        onChange={(e) =>
          setForm({
            ...form,
            [f.name]:
              f.type === "number" ? Number(e.target.value) : e.target.value,
          })
        }
      />
    );
  };

  const status = useQueryStatus([dataQuery]);
  if (status.blocked) return status.notice;
  return (
    <Card className="overflow-hidden">
      {status.notice}
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3.5">
        <div className="text-sm font-semibold">{title}</div>
        <div className="flex items-center gap-2">
          {totalRows > 0 && (
            <SearchInput
              value={search.q}
              onChange={search.setQ}
              placeholder="ค้นหาในตาราง…"
              className="w-44 sm:w-56"
            />
          )}
          {canWrite && (
            <Button size="sm" onClick={() => openModal()}>
              <Plus /> {addLabel}
            </Button>
          )}
        </div>
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            {columns.map((c, i) => (
              <TableHead key={i} className={c.className}>
                {c.header}
              </TableHead>
            ))}
            {(canWrite || canDelete) && <TableHead className="w-24" />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {isLoading && (
            <TableRow>
              <TableCell
                colSpan={columns.length + 1}
                className="text-center text-muted-foreground py-8"
              >
                กำลังโหลด…
              </TableCell>
            </TableRow>
          )}
          {pg.slice.map((r: any, idx: number) => (
            <TableRow key={r.id ?? idx}>
              {columns.map((c, i) => (
                <TableCell key={i} className={c.className}>
                  {c.cell(r)}
                </TableCell>
              ))}
              {(canWrite || canDelete) && (
                <TableCell>
                  <div className="flex gap-1">
                    {canWrite && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => openModal(r)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive"
                        onClick={async () => {
                          const ok = await confirm({
                            title: "ยืนยันลบรายการนี้?",
                            description: title
                              ? `รายการใน “${title}” จะถูกลบและย้อนกลับไม่ได้`
                              : "รายการนี้จะถูกลบและย้อนกลับไม่ได้",
                            confirmText: "ลบ",
                            cancelText: "ยกเลิก",
                            destructive: true,
                          });
                          if (ok) del.mutate(r.id);
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
          {!isLoading && totalRows === 0 && (
            <TableRow>
              <TableCell
                colSpan={columns.length + 1}
                className="text-center text-muted-foreground py-8"
              >
                ยังไม่มีข้อมูล
              </TableCell>
            </TableRow>
          )}
          {!isLoading && totalRows > 0 && search.rows.length === 0 && (
            <TableRow>
              <TableCell
                colSpan={columns.length + 1}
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? "แก้ไข" : addLabel}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            {fields.map((f) => (
              <div key={f.name} className="space-y-1.5">
                <Label>{f.label}</Label>
                {renderField(f)}
              </div>
            ))}
            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
              >
                ยกเลิก
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {save.isPending ? "กำลังบันทึก…" : "บันทึก"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
