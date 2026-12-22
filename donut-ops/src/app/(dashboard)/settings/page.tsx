"use client";
import { useState } from "react";
import { roleLabel } from "@/lib/rbac";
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
import { Plus } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { dt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";

export default function SettingsPage() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<any>({ password: "123456" });
  const { data: users } = useQuery({
    queryKey: ["users"],
    queryFn: () => api("/users"),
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
  const pgUsers = usePagination((users ?? []) as any[], 10);
  const pgAudit = usePagination((audit ?? []) as any[], 15);

  const create = useMutation({
    mutationFn: () =>
      api("/users", { method: "POST", body: JSON.stringify(form) }),
    onSuccess: () => {
      toast.success("สร้างผู้ใช้แล้ว");
      setOpen(false);
      setForm({ password: "123456" });
      qc.invalidateQueries({ queryKey: ["users"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">ตั้งค่า / ผู้ใช้</h1>
        <p className="text-sm text-muted-foreground mt-1">
          RBAC 7 บทบาท · outlet scope · audit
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
            <div className="flex items-center justify-between border-b px-5 py-3">
              <div className="text-sm font-semibold">ผู้ใช้งาน</div>
              <Button size="sm" onClick={() => setOpen(true)}>
                <Plus /> เพิ่มผู้ใช้
              </Button>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>ชื่อ</TableHead>
                  <TableHead>อีเมล</TableHead>
                  <TableHead>บทบาท</TableHead>
                  <TableHead>สาขา</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pgUsers.slice.map((u: any) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.name}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {u.email}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {roleLabel(u.role)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {u.outlet ?? "ทุกสาขา"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={pgUsers.page} pages={pgUsers.pages} total={pgUsers.total} onPage={pgUsers.setPage} unit="คน" />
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
              <Pager page={pgAudit.page} pages={pgAudit.pages} total={pgAudit.total} onPage={pgAudit.setPage} />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>เพิ่มผู้ใช้</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">ชื่อ</label>
              <Input
                className="mt-1"
                value={form.name ?? ""}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm font-medium">อีเมล</label>
              <Input
                className="mt-1"
                value={form.email ?? ""}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm font-medium">รหัสผ่าน</label>
              <Input
                className="mt-1"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
            </div>
            <div>
              <label className="text-sm font-medium">บทบาท</label>
              <Select
                value={form.roleId}
                onValueChange={(v) => setForm({ ...form, roleId: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="เลือกบทบาท" />
                </SelectTrigger>
                <SelectContent>
                  {(roles ?? []).map((r: any) => (
                    <SelectItem key={r.id} value={r.id}>
                      {roleLabel(r.name)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">สาขา</label>
              <Select
                value={form.outletId}
                onValueChange={(v) => setForm({ ...form, outletId: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="ทุกสาขา" />
                </SelectTrigger>
                <SelectContent>
                  {(outlets ?? []).map((o: any) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">
                โซน/จังหวัด (เฉพาะผู้จัดการเครือข่าย)
              </label>
              <Input
                className="mt-1"
                placeholder="เช่น อุดรธานี / ขอนแก่น"
                value={form.region ?? ""}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button onClick={() => create.mutate()} disabled={create.isPending}>
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
