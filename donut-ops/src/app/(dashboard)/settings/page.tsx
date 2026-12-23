"use client";
import { useMemo, useState } from "react";
import { roleLabel } from "@/lib/rbac";
import {
  buildGroups,
  paginateGroups,
  CENTRAL_ROLES,
  OUTLET_TYPE_TH,
  type UserGroup,
} from "@/lib/userGroups";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import {
  Plus,
  Search,
  Pencil,
  Archive,
  RotateCcw,
  Phone,
  GraduationCap,
  MoreHorizontal,
  Store,
  Factory,
  Building2,
  Eye,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { dt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";

const ROLE_ORDER = [
  "HQ_ADMIN",
  "EXECUTIVE",
  "NETWORK_MANAGER",
  "DC_STAFF",
  "STORE_MANAGER",
  "CASHIER",
  "ACCOUNTANT",
];

const STATUS_META: Record<string, { label: string; dot: string; badge: any }> =
  {
    ACTIVE: { label: "ทำงาน", dot: "bg-success", badge: "success" },
    RESIGNED: { label: "ลาออก", dot: "bg-muted-foreground", badge: "muted" },
    TERMINATED: {
      label: "เลิกจ้าง",
      dot: "bg-destructive",
      badge: "destructive",
    },
  };

function useGroupPages(groups: UserGroup[], minPer = 10) {
  const [page, setPage] = useState(0);
  const pages = useMemo(() => paginateGroups(groups, minPer), [groups, minPer]);
  const safe = Math.min(page, Math.max(0, pages.length - 1));
  return { pages, page: safe, setPage, current: pages[safe] ?? [] };
}

const EDUCATION = ["ม.6 / เท่าเทียม", "ปวช.", "ปวส.", "ป.ตรี", "ป.โท", "อื่น ๆ"];

// บทบาทที่ต้องผูกสาขาที่ประจำ (ใช้สลับการแสดงฟิลด์สาขาในฟอร์ม)
const OUTLET_ROLES = ["STORE_MANAGER", "CASHIER", "DC_STAFF"];

function isoDate(v: any) {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString().slice(0, 10);
}

function StatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? STATUS_META.ACTIVE;
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px]">
      <span className={`h-1.5 w-1.5 rounded-full ${m.dot}`} />
      {m.label}
    </span>
  );
}

function placeOf(u: any) {
  return u.outlet ?? (u.region ? `โซน${u.region}` : "ทั้งเครือข่าย");
}

export default function SettingsPage() {
  const qc = useQueryClient();
  const [view, setView] = useState<"active" | "archived">("active");
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [detail, setDetail] = useState<any>(null);
  const [form, setForm] = useState<any>({});

  const { data: users } = useQuery({
    queryKey: ["users", "active"],
    queryFn: () => api("/users?view=active"),
  });
  const { data: archived } = useQuery({
    queryKey: ["users", "archived"],
    queryFn: () => api("/users?view=archived"),
  });
  const { data: roles } = useQuery({
    queryKey: ["roles"],
    queryFn: () => api("/roles"),
  });
  const { data: outlets } = useQuery({
    queryKey: ["outlets"],
    queryFn: () => api("/outlets"),
  });
  const { data: audit } = useQuery({
    queryKey: ["audit"],
    queryFn: () => api("/audit-logs"),
  });

  const active = (users ?? []) as any[];
  const archivedList = (archived ?? []) as any[];

  const filtered = useMemo(() => {
    const src = view === "active" ? active : archivedList;
    const key = q.trim().toLowerCase();
    return src.filter((u) => {
      if (roleFilter !== "ALL" && u.role !== roleFilter) return false;
      if (
        view === "active" &&
        statusFilter !== "ALL" &&
        u.status !== statusFilter
      )
        return false;
      if (!key) return true;
      return [u.name, u.email, u.phone, placeOf(u)]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(key));
    });
  }, [view, q, roleFilter, statusFilter, users, archived]);

  const outletOrder = useMemo(
    () =>
      ((outlets ?? []) as any[])
        .map((o) => o.province)
        .filter(Boolean) as string[],
    [outlets],
  );
  const groups = useMemo(
    () => buildGroups(filtered, outletOrder),
    [filtered, outletOrder],
  );
  const gp = useGroupPages(groups, 10);
  const pgAudit = usePagination((audit ?? []) as any[], 15);

  const refreshUsers = () => {
    qc.invalidateQueries({ queryKey: ["users"] });
    qc.invalidateQueries({ queryKey: ["audit"] });
    qc.invalidateQueries({ queryKey: ["admin-console"] });
  };

  const save = useMutation({
    mutationFn: (payload: any) =>
      editing
        ? api(`/users/${editing.id}`, {
            method: "PATCH",
            body: JSON.stringify(payload),
          })
        : api("/users", { method: "POST", body: JSON.stringify(payload) }),
    onSuccess: () => {
      toast.success(editing ? "บันทึกการแก้ไขแล้ว" : "สร้างผู้ใช้แล้ว");
      setOpen(false);
      setEditing(null);
      setForm({});
      refreshUsers();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const archive = useMutation({
    mutationFn: (id: string) => api(`/users/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("พักใช้งานบัญชีแล้ว (ข้อมูลเดิมทั้งหมด ยังอยู่)");
      setDetail(null);
      refreshUsers();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const restore = useMutation({
    mutationFn: (id: string) => api(`/users/${id}/restore`, { method: "POST" }),
    onSuccess: () => {
      toast.success("กู้คืนบัญชีแล้ว — สถานะกลับเป็น ทำงาน");
      refreshUsers();
    },
    onError: (e: any) => toast.error(e.message),
  });

  function openCreate() {
    setEditing(null);
    setForm({
      password: "123456",
      status: "ACTIVE",
      startDate: isoDate(new Date()),
      education: "ป.ตรี",
    });
    setOpen(true);
  }

  function openEdit(u: any) {
    setEditing(u);
    setForm({
      firstName: u.firstName ?? "",
      lastName: u.lastName ?? "",
      email: u.email,
      phone: u.phone ?? "",
      education: u.education ?? "",
      startDate: isoDate(u.startDate),
      endDate: isoDate(u.endDate),
      status: u.status,
      roleId: u.roleId,
      outletId: u.outletId ?? "",
      region: u.region ?? "",
      password: "",
    });
    setOpen(true);
  }

  function submitForm() {
    if (!form.firstName && !form.lastName)
      return toast.error("กรุณากรอกชื่อหรือสกุล");
    if (!form.email) return toast.error("กรุณากรอกอีเมล");
    if (!form.roleId) return toast.error("กรุณาเลือกบทบาท");
    const payload: any = {
      firstName: form.firstName || null,
      lastName: form.lastName || null,
      email: form.email,
      phone: form.phone || null,
      education: form.education || null,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
      status: form.status || "ACTIVE",
      roleId: form.roleId,
      outletId: form.outletId || null,
      region: form.region || null,
    };
    if (form.password) payload.password = form.password;
    save.mutate(payload);
  }

  const roleOptions = roles ?? [];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">ตั้งค่า / ผู้ใช้</h1>
        <p className="text-sm text-muted-foreground mt-1">
          RBAC 7 บทบาท · outlet scope · บัญชีที่พักใช้งานจะถูกซ่อนและไม่กระทบข้อมูลเดิม
        </p>
      </div>
      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">ผู้ใช้</TabsTrigger>
          <TabsTrigger value="roles">บทบาท / สิทธิ์</TabsTrigger>
          <TabsTrigger value="audit">Audit Log</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <Card>
            <div className="flex flex-wrap items-center gap-2 border-b px-5 py-3">
              <div className="inline-flex rounded-md border p-0.5">
                <Button
                  size="sm"
                  variant={view === "active" ? "secondary" : "ghost"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setView("active")}
                >
                  กำลังใช้งาน ({active.length})
                </Button>
                <Button
                  size="sm"
                  variant={view === "archived" ? "secondary" : "ghost"}
                  className="h-7 px-2.5 text-xs"
                  onClick={() => setView("archived")}
                >
                  พักใช้งาน ({archivedList.length})
                </Button>
              </div>

              <div className="relative min-w-[190px] flex-1">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <Input
                  className="h-8 pl-8 text-[13px]"
                  placeholder="ค้นหาชื่อ / อีเมล / เบอร์โทร"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </div>

              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger className="h-8 w-[150px] text-[13px]">
                  <SelectValue placeholder="ทุกบทบาท" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="ALL">ทุกบทบาท</SelectItem>
                  {ROLE_ORDER.map((r) => (
                    <SelectItem key={r} value={r}>
                      {roleLabel(r)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {view === "active" && (
                <Button size="sm" className="h-8" onClick={openCreate}>
                  <Plus /> เพิ่มผู้ใช้
                </Button>
              )}
            </div>

            {gp.current.length === 0 && (
              <div className="px-5 py-12 text-center text-sm text-muted-foreground">
                {view === "archived"
                  ? "ยังไม่มีบัญชีที่พักใช้งาน"
                  : "ไม่พบผู้ใช้ที่ตรงกับเงื่อนไข"}
              </div>
            )}

            {gp.current.map((g) => {
              const Icon =
                g.kind === "hub"
                  ? Factory
                  : g.kind === "province"
                    ? Store
                    : Building2;
              const total =
                g.people.length +
                (g.subs ?? []).reduce((a, s) => a + s.people.length, 0);
              return (
                <div key={g.id} className="border-b last:border-b-0">
                  <div className="flex items-center gap-2.5 bg-muted/35 px-5 py-2">
                    <span className="grid h-6 w-6 place-items-center rounded-md border bg-background text-muted-foreground">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[13px] font-semibold tracking-tight">
                      {g.title}
                    </span>
                    <Badge variant="outline" className="font-normal">
                      {g.tag}
                    </Badge>
                    <span className="ml-auto text-[11.5px] text-muted-foreground num">
                      {total} คน
                    </span>
                  </div>

                  {g.people.map((u) => (
                    <UserRow
                      key={u.id}
                      u={u}
                      view={view}
                      onOpen={setDetail}
                      onEdit={openEdit}
                      onArchive={(id) => archive.mutate(id)}
                      onRestore={(id) => restore.mutate(id)}
                    />
                  ))}

                  {(g.subs ?? []).map((s) => (
                    <div key={s.id}>
                      <div className="flex items-center gap-2 border-t px-5 py-1.5 text-[11.5px] text-muted-foreground">
                        <Store className="h-3.5 w-3.5" />
                        <span className="font-medium text-foreground/80">
                          {s.name}
                        </span>
                        <Badge variant="muted" className="font-normal">
                          {OUTLET_TYPE_TH[s.type] ?? s.type}
                        </Badge>
                        <span className="num">· {s.people.length} คน</span>
                      </div>
                      {s.people.map((u) => (
                        <UserRow
                          key={u.id}
                          u={u}
                          view={view}
                          indent
                          onOpen={setDetail}
                          onEdit={openEdit}
                          onArchive={(id) => archive.mutate(id)}
                          onRestore={(id) => restore.mutate(id)}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              );
            })}

            <Pager
              page={gp.page + 1}
              pages={Math.max(1, gp.pages.length)}
              total={filtered.length}
              onPage={(n) => gp.setPage(n - 1)}
              unit="คน"
              note="จุดเขียว = ทำงาน"
            />
          </Card>
        </TabsContent>

        <TabsContent value="roles">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>บทบาท</TableHead>
                    <TableHead className="text-right">จำนวนสิทธิ์</TableHead>
                    <TableHead>สิทธิ์</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(roles ?? []).map((r: any) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium align-top">
                        {roleLabel(r.name)}
                      </TableCell>
                      <TableCell className="text-right num align-top">
                        {(r.permissions ?? []).length}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {(r.permissions ?? [])
                            .slice(0, 12)
                            .map((p: string) => (
                              <Badge
                                key={p}
                                variant="muted"
                                className="font-normal text-[11px]"
                              >
                                {p}
                              </Badge>
                            ))}
                          {(r.permissions ?? []).length > 12 && (
                            <span className="text-xs text-muted-foreground">
                              +{(r.permissions ?? []).length - 12}
                            </span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>เวลา</TableHead>
                    <TableHead>ผู้ใช้</TableHead>
                    <TableHead>การกระทำ</TableHead>
                    <TableHead>เอนทิตี</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pgAudit.slice.map((a: any) => (
                    <TableRow key={a.id}>
                      <TableCell className="text-muted-foreground text-xs">
                        {dt(a.createdAt)}
                      </TableCell>
                      <TableCell>{a.user}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{a.action}</Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {a.entity} {a.entityId ? `· ${a.entityId}` : ""}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pager
                page={pgAudit.page}
                pages={pgAudit.pages}
                total={pgAudit.total}
                onPage={pgAudit.setPage}
              />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* รายละเอียดบัญชี — ของที่ไม่น่าเบียดในตาราง */}
      <Dialog open={!!detail} onOpenChange={(v) => !v && setDetail(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {detail?.name}
              {detail && (
                <StatusBadge
                  status={detail.deletedAt ? "RESIGNED" : detail.status}
                />
              )}
            </DialogTitle>
          </DialogHeader>
          {detail && (
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Field label="อีเมล" value={detail.email} mono />
                <Field label="บทบาท" value={roleLabel(detail.role)} />
                <Field label="สาขา / เขต" value={placeOf(detail)} />
                <Field
                  label="เบอร์โทร"
                  value={detail.phone || "ไม่ระบุ"}
                  icon={<Phone className="h-3 w-3" />}
                />
                <Field
                  label="วุฒิการศึกษา"
                  value={detail.education || "ไม่ระบุ"}
                  icon={<GraduationCap className="h-3 w-3" />}
                />
                <Field
                  label="วันที่เริ่มงาน"
                  value={
                    detail.startDate ? dt(detail.startDate, false) : "ไม่ระบุ"
                  }
                />
                <Field
                  label="วันที่สิ้นสุดการทำงาน"
                  value={detail.endDate ? dt(detail.endDate, false) : "—"}
                />
                <Field
                  label={detail.deletedAt ? "พักใช้งานเมื่อ" : "สร้างบัญชีเมื่อ"}
                  value={dt(detail.deletedAt ?? detail.createdAt)}
                />
              </div>
              <div className="border-t pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
                  สิทธิ์ของบทบาทนี้
                </p>
                <div className="flex flex-wrap gap-1">
                  {(
                    (roleOptions as any[])?.find((r) => r.name === detail.role)
                      ?.permissions ?? []
                  ).map((p: string) => (
                    <Badge
                      key={p}
                      variant="muted"
                      className="font-normal text-[11px]"
                    >
                      {p}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            {view === "active" && (
              <Button
                variant="outline"
                onClick={() => {
                  const u = detail;
                  setDetail(null);
                  openEdit(u);
                }}
              >
                <Pencil /> แก้ไข
              </Button>
            )}
            <Button variant="ghost" onClick={() => setDetail(null)}>
              ปิด
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ฟอร์ม เพิ่ม / แก้ไข */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? `แก้ไขผู้ใช้ · ${editing.name}` : "เพิ่มผู้ใช้"}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <FormCol label="ชื่อ">
              <Input
                value={form.firstName ?? ""}
                onChange={(e) =>
                  setForm({ ...form, firstName: e.target.value })
                }
                placeholder="เช่น วิไล"
              />
            </FormCol>
            <FormCol label="สกุล">
              <Input
                value={form.lastName ?? ""}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                placeholder="เช่น จันทะคัด"
              />
            </FormCol>
            <FormCol label="อีเมล">
              <Input
                type="email"
                value={form.email ?? ""}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="name@donutops.test"
              />
            </FormCol>
            <FormCol
              label={editing ? "ตั้งรหัสผ่านใหม่ (เว้นว่าง = ไม่เปลี่ยน)" : "รหัสผ่าน"}
            >
              <Input
                value={form.password ?? ""}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder={editing ? "••••••" : "123456"}
              />
            </FormCol>
            <FormCol label="บทบาท">
              <Select
                value={form.roleId}
                onValueChange={(v) => setForm({ ...form, roleId: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="เลือกบทบาท" />
                </SelectTrigger>
                <SelectContent>
                  {(roleOptions as any[]).map((r: any) => (
                    <SelectItem key={r.id} value={r.id}>
                      {roleLabel(r.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormCol>
            <FormCol label="สถานะการทำงาน">
              <Select
                value={form.status ?? "ACTIVE"}
                onValueChange={(v) => setForm({ ...form, status: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS_META).map(([k, v]) => (
                    <SelectItem key={k} value={k}>
                      {v.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormCol>

            {OUTLET_ROLES.includes(
              (roleOptions as any[])?.find((r) => r.id === form.roleId)?.name ??
                "",
            ) && (
              <FormCol label="สาขาที่ประจำ">
                <Select
                  value={form.outletId}
                  onValueChange={(v) => setForm({ ...form, outletId: v })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="เลือกสาขา" />
                  </SelectTrigger>
                  <SelectContent>
                    {(outlets ?? []).map((o: any) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FormCol>
            )}

            {(roleOptions as any[])?.find((r) => r.id === form.roleId)?.name ===
              "NETWORK_MANAGER" && (
              <FormCol label="โซน / จังหวัดที่ดูแล">
                <Input
                  value={form.region ?? ""}
                  onChange={(e) => setForm({ ...form, region: e.target.value })}
                  placeholder="เช่น อุดรธานี"
                />
              </FormCol>
            )}

            <FormCol label="เบอร์โทร">
              <Input
                value={form.phone ?? ""}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="081-234-5678"
              />
            </FormCol>
            <FormCol label="วุฒิการศึกษา">
              <Select
                value={form.education}
                onValueChange={(v) => setForm({ ...form, education: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="เลือกวุฒิ" />
                </SelectTrigger>
                <SelectContent>
                  {EDUCATION.map((e) => (
                    <SelectItem key={e} value={e}>
                      {e}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormCol>
            <FormCol label="วันที่เริ่มงาน">
              <Input
                type="date"
                value={form.startDate ?? ""}
                onChange={(e) =>
                  setForm({ ...form, startDate: e.target.value })
                }
              />
            </FormCol>
            {form.status && form.status !== "ACTIVE" && (
              <FormCol label="วันที่สิ้นสุดการทำงาน">
                <Input
                  type="date"
                  value={form.endDate ?? ""}
                  onChange={(e) =>
                    setForm({ ...form, endDate: e.target.value })
                  }
                />
              </FormCol>
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button onClick={submitForm} disabled={save.isPending}>
              {editing ? "บันทึกการแก้ไข" : "สร้างผู้ใช้"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({
  label,
  value,
  mono,
  icon,
}: {
  label: string;
  value: string;
  mono?: boolean;
  icon?: React.ReactNode;
}) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
        {label}
      </p>
      <p
        className={`mt-0.5 text-[13.5px] flex items-center gap-1.5 ${mono ? "font-mono text-xs" : ""}`}
      >
        {icon}
        {value}
      </p>
    </div>
  );
}

function FormCol({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className={label.length > 22 ? "col-span-2" : ""}>
      <label className="text-[13px] font-medium">{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function UserRow({
  u,
  view,
  indent,
  onOpen,
  onEdit,
  onArchive,
  onRestore,
}: {
  u: any;
  view: "active" | "archived";
  indent?: boolean;
  onOpen: (u: any) => void;
  onEdit: (u: any) => void;
  onArchive: (id: string) => void;
  onRestore: (id: string) => void;
}) {
  const initials =
    `${u.firstName?.[0] ?? ""}${u.lastName?.[0] ?? ""}`.trim() ||
    (u.name ?? "").slice(0, 2);
  const meta = STATUS_META[u.status] ?? STATUS_META.ACTIVE;
  const confirm = useConfirm();
  return (
    <div
      className={`group flex h-11 cursor-pointer items-center gap-2.5 border-t text-[13px] hover:bg-muted/40 ${
        indent ? "pl-11 pr-5" : "px-5"
      }`}
      onClick={() => onOpen(u)}
    >
      <span className="grid h-6 w-6 flex-none place-items-center rounded-md border bg-muted/40 text-[11px] font-semibold text-muted-foreground">
        {initials}
      </span>
      <span className="w-[128px] flex-none truncate font-medium">{u.name}</span>
      <span className="hidden min-w-0 flex-1 truncate text-[11.5px] text-muted-foreground md:block">
        {u.email}
      </span>
      <Badge variant="muted" className="flex-none font-normal">
        {roleLabel(u.role)}
      </Badge>
      <span className="ml-auto flex-none md:ml-0">
        {u.phone ? (
          <span className="font-mono text-[11.5px] text-muted-foreground">
            {u.phone}
          </span>
        ) : null}
      </span>
      <span className="flex w-[70px] flex-none items-center justify-end">
        {u.deletedAt ? (
          <Badge variant="muted" className="font-normal">
            พักอยู่
          </Badge>
        ) : u.status === "ACTIVE" ? (
          <span className="h-1.5 w-1.5 rounded-full bg-success" title="ทำงาน" />
        ) : (
          <Badge variant={meta.badge} className="font-normal">
            {meta.label}
          </Badge>
        )}
      </span>
      <span
        className="w-7 flex-none text-right"
        onClick={(e) => e.stopPropagation()}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              className="h-6 w-6 text-muted-foreground opacity-0 group-hover:opacity-100 data-[state=open]:opacity-100"
              aria-label={`จัดการบัญชี ${u.name}`}
            >
              <MoreHorizontal className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-40">
            <DropdownMenuItem onClick={() => onOpen(u)}>
              <Eye className="h-3.5 w-3.5" /> ดูรายละเอียด
            </DropdownMenuItem>
            {view === "active" ? (
              <>
                <DropdownMenuItem onClick={() => onEdit(u)}>
                  <Pencil className="h-3.5 w-3.5" /> แก้ไข
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={async () => {
                    const ok = await confirm({
                      title: `พักใช้งานบัญชี “${u.name}”?`,
                      description: "บัญชีนี้จะล็อกอินไม่ได้และถูกซ่อน แต่ข้อมูลเดิมยังอยู่ทั้งหมด",
                      confirmText: "พักใช้งาน",
                      destructive: true,
                    });
                    if (ok) onArchive(u.id);
                  }}
                >
                  <Archive className="h-3.5 w-3.5" /> พักใช้งาน
                </DropdownMenuItem>
              </>
            ) : (
              <DropdownMenuItem
                onClick={async () => {
                  const ok = await confirm({
                    title: `กู้คืนบัญชี “${u.name}”?`,
                    description: "สถานะจะกลับเป็น ทำงาน และล็อกอินได้อีกครั้ง",
                    confirmText: "กู้คืน",
                  });
                  if (ok) onRestore(u.id);
                }}
              >
                <RotateCcw className="h-3.5 w-3.5" /> กู้คืนบัญชี
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </span>
    </div>
  );
}
