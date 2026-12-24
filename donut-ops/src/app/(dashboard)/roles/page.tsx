"use client";
import { queryFailure } from "@/components/QueryStatus";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/PageHeader";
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Plus, Pencil, Trash2, ShieldCheck, Lock } from "lucide-react";
import { api } from "@/lib/client";
import { roleLabel, permissionLabel } from "@/lib/rbac";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm";

type RoleItem = {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  userCount: number;
  permissions: string[];
};

const LOCKED_ADMIN_PERMS = new Set(["user.read", "user.write", "admin.view"]);

const GROUP_LABELS: Record<string, string> = {
  master: "ข้อมูลหลัก",
  franchise: "แฟรนไชส์",
  purchase: "จัดซื้อ (PO)",
  stock: "สต๊อก",
  lot: "ล็อตสินค้า",
  dispatch: "จัดส่ง (DO)",
  trip: "รอบส่ง",
  stockrequest: "คำขอสินค้า",
  replenishment: "เติมสต๊อก",
  finance: "การเงิน",
  cost: "ต้นทุน",
  shift: "กะเงินสด",
  sales: "ขายปลีก (POS)",
  wholesale: "ขายส่ง",
  waste: "ของเสีย",
  expense: "รายจ่าย",
  report: "รายงาน",
  executive: "ผู้บริหาร",
  forecast: "คาดการณ์",
  notification: "การแจ้งเตือน",
  user: "บัญชีผู้ใช้ / บทบาท",
  audit: "ประวัติกิจกรรม",
  admin: "เครื่องมือผู้ดูแล",
};

function groupPermissions(perms: string[]) {
  const map = new Map<string, string[]>();
  for (const key of perms) {
    const prefix = key.split(".")[0] ?? "other";
    const list = map.get(prefix) ?? [];
    list.push(key);
    map.set(prefix, list);
  }
  return [...map.entries()].map(([group, keys]) => ({
    group,
    label: GROUP_LABELS[group] ?? group,
    keys,
  }));
}

export default function RolesPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<RoleItem | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<string[]>([]);

  const rolesDataQueryState = useQuery({
    queryKey: ["roles"],
    queryFn: () => api<RoleItem[]>("/roles"),
  });
  const { data: rolesData, isLoading } = rolesDataQueryState;
  const permsDataQueryState = useQuery({
    queryKey: ["permissions"],
    queryFn: () => api<string[]>("/permissions"),
  });
  const { data: permsData } = permsDataQueryState;

  const roles = rolesData ?? [];
  const groups = useMemo(() => groupPermissions(permsData ?? []), [permsData]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["roles"] });
    qc.invalidateQueries({ queryKey: ["admin-console"] });
    qc.invalidateQueries({ queryKey: ["audit"] });
  };

  const save = useMutation({
    mutationFn: () =>
      editing
        ? api(`/roles/${editing.id}`, {
            method: "PATCH",
            body: JSON.stringify({
              ...(!editing.isSystem ? { name: name.trim().toUpperCase() } : {}),
              description: description.trim() || null,
              permissions: selected,
            }),
          })
        : api("/roles", {
            method: "POST",
            body: JSON.stringify({
              name: name.trim().toUpperCase(),
              description: description.trim() || null,
              permissions: selected,
            }),
          }),
    onSuccess: () => {
      toast.success(editing ? "บันทึกสิทธิ์บทบาทแล้ว" : "สร้างบทบาทใหม่แล้ว");
      setOpen(false);
      setEditing(null);
      refresh();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api(`/roles/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("ลบบทบาทแล้ว");
      refresh();
    },
    onError: (e: any) => toast.error(e.message),
  });

  function openCreate() {
    setEditing(null);
    setName("");
    setDescription("");
    setSelected(["notification.read"]);
    setOpen(true);
  }

  function openEdit(r: RoleItem) {
    setEditing(r);
    setName(r.name);
    setDescription(r.description ?? "");
    setSelected([...(r.permissions ?? [])]);
    setOpen(true);
  }

  function togglePerm(key: string) {
    if (editing?.name === "HQ_ADMIN" && LOCKED_ADMIN_PERMS.has(key)) return;
    setSelected((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  }

  function toggleGroup(keys: string[]) {
    const allChecked = keys.every((k) => selected.includes(k));
    if (allChecked) {
      setSelected((prev) =>
        prev.filter(
          (k) =>
            !keys.includes(k) ||
            (editing?.name === "HQ_ADMIN" && LOCKED_ADMIN_PERMS.has(k)),
        ),
      );
    } else {
      setSelected((prev) => [...new Set([...prev, ...keys])]);
    }
  }

  async function handleDelete(r: RoleItem) {
    const ok = await confirm({
      title: `ลบบทบาท “${r.name}”`,
      description: "บทบาทนี้จะถูกลบออกจากระบบถาวร (เฉพาะบทบาทที่ไม่มีผู้ใช้)",
      confirmText: "ลบ",
    });
    if (ok) remove.mutate(r.id);
  }

  const failure = queryFailure([rolesDataQueryState, permsDataQueryState]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          <p className="text-sm text-muted-foreground mt-1">
            สร้างบทบาทและกำหนดสิทธิ์การเข้าถึง API / เมนูในระบบ · มีผลเมื่อผู้ใช้รีเฟรชเซสชัน
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus className="h-4 w-4" /> สร้างบทบาท
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>บทบาท</TableHead>
                <TableHead>ประเภท</TableHead>
                <TableHead className="text-right">ผู้ใช้</TableHead>
                <TableHead className="text-right">จำนวนสิทธิ์</TableHead>
                <TableHead>สิทธิ์ที่ถือ</TableHead>
                <TableHead className="w-[140px] text-right">จัดการ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="align-top">
                    <div className="font-medium flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-muted-foreground" />
                      {roleLabel(r.name)}
                    </div>
                    <div className="text-[11.5px] text-muted-foreground font-mono">
                      {r.name}
                    </div>
                    {r.description && (
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {r.description}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="align-top">
                    <Badge variant={r.isSystem ? "secondary" : "outline"}>
                      {r.isSystem ? "มาตรฐานระบบ" : "กำหนดเอง"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right num align-top">
                    {r.userCount}
                  </TableCell>
                  <TableCell className="text-right num align-top">
                    {r.permissions.length}
                  </TableCell>
                  <TableCell className="align-top">
                    <div className="flex flex-wrap gap-1 max-w-md">
                      {r.permissions.slice(0, 8).map((p) => (
                        <Badge
                          key={p}
                          variant="muted"
                          className="font-normal text-[11px]"
                          title={p}
                        >
                          {permissionLabel(p)}
                        </Badge>
                      ))}
                      {r.permissions.length > 8 && (
                        <span className="text-xs text-muted-foreground self-center">
                          +{r.permissions.length - 8}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right align-top whitespace-nowrap">
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 mr-1.5"
                      onClick={() => openEdit(r)}
                    >
                      <Pencil className="h-3.5 w-3.5" /> แก้ไข
                    </Button>
                    {!r.isSystem && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-8 text-destructive hover:text-destructive"
                        disabled={r.userCount > 0}
                        onClick={() => handleDelete(r)}
                        title={
                          r.userCount > 0
                            ? "ไม่สามารถลบบทบาทที่มีผู้ใช้ผูกอยู่"
                            : "ลบบทบาท"
                        }
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {!isLoading && roles.length === 0 && (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="text-center text-muted-foreground py-10"
                  >
                    ไม่พบข้อมูลบทบาท
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-[88vh] flex flex-col">
          <DialogHeader>
            <DialogTitle>
              {editing
                ? `จัดการสิทธิ์ · ${roleLabel(editing.name)} (${editing.name})`
                : "สร้างบทบาทใหม่"}
            </DialogTitle>
          </DialogHeader>

          <div className="grid sm:grid-cols-2 gap-3 pb-2">
            <div>
              <label className="text-[11.5px] font-medium text-muted-foreground block mb-1">
                รหัสบทบาท (A-Z, 0-9, _)
              </label>
              <Input
                value={name}
                disabled={!!editing?.isSystem}
                onChange={(e) => setName(e.target.value.toUpperCase())}
                placeholder="เช่น AUDITOR"
              />
            </div>
            <div>
              <label className="text-[11.5px] font-medium text-muted-foreground block mb-1">
                คำอธิบาย
              </label>
              <Input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="เช่น ตรวจสอบเอกสารและประวัติย้อนหลัง"
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground border-y py-2">
            <span>
              เลือกแล้ว{" "}
              <strong className="text-foreground num">{selected.length}</strong>{" "}
              / {permsData?.length ?? 0} สิทธิ์
            </span>
            {editing?.name === "HQ_ADMIN" && (
              <span className="flex items-center gap-1">
                <Lock className="h-3 w-3" /> สิทธิ์หลักของแอดมินถูกล็อกไว้กันล็อกตัวเอง
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto pr-1 grid sm:grid-cols-2 gap-3 py-2">
            {groups.map((g) => {
              const allChecked = g.keys.every((k) => selected.includes(k));
              return (
                <div key={g.group} className="rounded-lg border p-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[13px] font-medium">{g.label}</span>
                    <button
                      type="button"
                      className="text-[11px] text-primary hover:underline"
                      onClick={() => toggleGroup(g.keys)}
                    >
                      {allChecked ? "ล้างกลุ่ม" : "เลือกทั้งหมด"}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {g.keys.map((key) => {
                      const locked =
                        editing?.name === "HQ_ADMIN" &&
                        LOCKED_ADMIN_PERMS.has(key);
                      const checked = selected.includes(key);
                      return (
                        <label
                          key={key}
                          className={`flex items-center gap-2 text-xs ${locked ? "opacity-75 cursor-not-allowed" : "cursor-pointer"}`}
                          title={key}
                        >
                          <input
                            type="checkbox"
                            className="h-3.5 w-3.5 rounded border shrink-0"
                            checked={checked}
                            disabled={locked}
                            onChange={() => togglePerm(key)}
                          />
                          <span className="text-[12.5px]">
                            {permissionLabel(key)}
                          </span>
                          {locked && (
                            <Lock className="h-3 w-3 text-muted-foreground shrink-0" />
                          )}
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          <DialogFooter className="pt-2 border-t">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button
              disabled={save.isPending || (!editing && !name.trim())}
              onClick={() => save.mutate()}
            >
              {editing ? "บันทึกการเปลี่ยนแปลง" : "สร้างบทบาท"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
