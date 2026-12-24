"use client";
import { useQueryStatus } from "@/components/QueryStatus";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useState } from "react";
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
import { Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";
import { SearchInput } from "@/components/Search";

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
  columns: all,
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
  const { data: session } = useSession();
  const storage = "branchflow.grid." + session?.user.id + "." + apiBase;
  const [prefs, setPrefs] = useState({
    q: "",
    sort: "name",
    dir: "asc",
    page: 1,
    hidden: [] as string[],
  });
  const { q, sort, dir, page, hidden } = prefs;
  useEffect(() => {
    try {
      const v = sessionStorage.getItem(storage);
      if (v) setPrefs(JSON.parse(v));
    } catch {}
  }, [storage]);
  const update = useCallback(
    (p: Partial<typeof prefs>) => {
      const v = { ...prefs, ...p };
      setPrefs(v);
      sessionStorage.setItem(storage, JSON.stringify(v));
    },
    [prefs, storage],
  );
  const columns = all.filter((c) => !hidden.includes(c.header));
  const params = new URLSearchParams({ q, sort, dir, page: String(page) });
  const dataQuery = useQuery({
    queryKey: [apiBase, "grid", params.toString()],
    queryFn: () => api("/" + apiBase + "?" + params),
  });
  const data = dataQuery.data?.rows ?? [],
    totalRows = dataQuery.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(totalRows / 20));
  useEffect(() => {
    if (dataQuery.isSuccess && page > pages) update({ page: pages });
  }, [page, pages, dataQuery.isSuccess, update]);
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
    const values = { ...form };
    for (const field of fields) {
      const value = values[field.name];
      if (field.type === "number") {
        if (value === "" || value == null) delete values[field.name];
        else values[field.name] = Number(value);
      }
    }
    if (apiBase === "products" && values.barcode === "") values.barcode = null;
    if (apiBase === "promotions" && values.scopeId === "")
      values.scopeId = null;
    save.mutate(values);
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
            [f.name]: e.target.value,
          })
        }
      />
    );
  };

  const status = useQueryStatus([dataQuery]);

  return (
    <Card className="overflow-hidden">
      {status.notice}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
        <div className="text-sm font-semibold">{title}</div>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput
            value={q}
            onChange={(q) => update({ q, page: 1 })}
            placeholder="ค้นหาในตาราง…"
            className="w-44"
          />
          <select
            className="rounded-lg border p-2 text-sm bg-card"
            aria-label="เรียงตาม"
            value={sort}
            onChange={(e) => update({ sort: e.target.value, page: 1 })}
          >
            <option value="name">ชื่อ</option>
            {apiBase === "products" && (
              <>
                <option value="sku">SKU</option>
                <option value="barcode">บาร์โค้ด</option>
              </>
            )}
            {apiBase === "outlets" && (
              <>
                <option value="code">รหัส</option>
                <option value="province">จังหวัด</option>
              </>
            )}
          </select>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              update({ dir: dir === "asc" ? "desc" : "asc", page: 1 })
            }
          >
            {dir === "asc" ? "น้อยไปมาก" : "มากไปน้อย"}
          </Button>
          <details>
            <summary className="cursor-pointer text-sm">คอลัมน์</summary>
            {all.map((c) => (
              <label key={c.header} className="block text-sm">
                <input
                  type="checkbox"
                  checked={!hidden.includes(c.header)}
                  disabled={columns.length === 1 && columns.includes(c)}
                  onChange={() =>
                    update({
                      hidden: hidden.includes(c.header)
                        ? hidden.filter((h) => h !== c.header)
                        : [...hidden, c.header],
                    })
                  }
                />{" "}
                {c.header}
              </label>
            ))}
          </details>
          {session?.user.permissions.includes("report.export") && (
            <a
              className="text-sm text-primary underline"
              href={"/api/v1/" + apiBase + "?" + params + "&export=csv"}
            >
              ส่งออกรายชื่อ
            </a>
          )}
          {canWrite && (
            <Button size="sm" onClick={() => openModal()}>
              <Plus /> {addLabel}
            </Button>
          )}
        </div>
      </div>
      {!status.blocked && (
        <>
          <Table className="data-grid">
            <TableHeader className="sticky top-0 z-10 bg-card">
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
              {data.map((r: any, idx: number) => (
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
              {!q && totalRows === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1}
                    className="text-center text-muted-foreground py-8"
                  >
                    ยังไม่มีข้อมูล
                  </TableCell>
                </TableRow>
              )}
              {q && totalRows === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={columns.length + 1}
                    className="text-center text-muted-foreground py-8"
                  >
                    ไม่พบข้อมูลที่ตรงกับคำว่า “{q}”
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          <Pager
            page={page}
            pages={pages}
            total={totalRows}
            onPage={(page) => update({ page })}
          />
        </>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editing
                ? `แก้ไข${title ? `ข้อมูล${title}` : "ข้อมูล"}`
                : `${addLabel}${title ? `ข้อมูล${title}` : ""}`}
            </DialogTitle>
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
