"use client";
import { useQueryStatus } from "@/components/QueryStatus";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  Database,
  Activity,
  Users,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  Boxes,
  Settings,
  Upload,
  Gauge,
} from "lucide-react";
import { api } from "@/lib/client";
import { fmt, dt } from "@/lib/utils";

function Stat({ icon: Icon, label, value, sub, tone }: any) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-center justify-between text-muted-foreground">
          <span className="text-[13px] font-medium">{label}</span>
          <Icon className="h-4 w-4" />
        </div>
        <div className="mt-3 text-2xl font-semibold tracking-tight num">
          {value}
        </div>
        {sub && (
          <div
            className={`mt-1 flex items-center gap-1 text-xs ${tone ?? "text-muted-foreground"}`}
          >
            {sub}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
const levelBadge: Record<string, any> = {
  ok: "success",
  warn: "warning",
  bad: "destructive",
  info: "muted",
};
function fmtUptime(s: number) {
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60);
  return h > 0
    ? `${h} ชม. ${m} นาที`
    : m > 0
      ? `${m} นาที ${s % 60} วิ`
      : `${s} วินาที`;
}

export function AdminConsole() {
  const router = useRouter();
  const dQuery = useQuery({
    queryKey: ["admin-console"],
    queryFn: () => api("/admin/console"),
  });
  const { data: d, isLoading } = dQuery;
  const c = d?.counts ?? {};
  const imp = d?.imports ?? {};
  const h = d?.health ?? {};

  const status = useQueryStatus([dQuery]);
  if (status.blocked) return status.notice;
  return (
    <div className="space-y-6">
      {status.notice}
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <ShieldCheck className="h-5 w-5" /> แดชบอร์ดระบบ
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            System &amp; Master Data Console · ผู้ดูแลระบบ
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/settings")}
          >
            <Settings className="h-4 w-4" /> บัญชีผู้ใช้งาน
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/roles")}
          >
            <ShieldCheck className="h-4 w-4" /> บทบาท &amp; สิทธิ์
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => router.push("/master")}
          >
            <Upload className="h-4 w-4" /> ข้อมูลหลัก / Import
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,180px),1fr))] gap-3">
        <Stat
          icon={Database}
          label="ฐานข้อมูล"
          value={h.dbOk ? "เชื่อมต่อ" : "ขัดข้อง"}
          tone={h.dbOk ? "text-success" : "text-destructive"}
          sub={
            h.dbOk ? (
              <>
                <CheckCircle2 className="h-3 w-3" /> SELECT 1 สำเร็จ
              </>
            ) : (
              <>
                <AlertTriangle className="h-3 w-3" /> ตรวจสอบการเชื่อมต่อ
              </>
            )
          }
        />
        <Stat
          icon={Clock}
          label="Uptime"
          value={fmtUptime(h.uptimeSec ?? 0)}
          sub={<span>{h.env}</span>}
        />
        <Stat
          icon={Gauge}
          label="เวอร์ชัน"
          value={h.version ?? "—"}
          sub={<span>Next.js 14 · Prisma</span>}
        />
        <Stat
          icon={Users}
          label="ผู้ใช้ (Active)"
          value={`${fmt(c.activeUsers ?? 0)}/${fmt(c.users ?? 0)}`}
          sub={
            <span>
              {c.roles ?? 0} บทบาท · {c.permissions ?? 0} สิทธิ์
            </span>
          }
        />
        <Stat
          icon={AlertTriangle}
          label="การแจ้งเตือน"
          value={fmt(d?.unread ?? 0)}
          tone={(d?.unread ?? 0) > 0 ? "text-warning" : "text-muted-foreground"}
          sub={<span>ยังไม่อ่าน</span>}
        />
      </div>

      <div className="grid xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" /> ความสมบูรณ์ของข้อมูลหลักและระบบ
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(d?.dataQuality ?? []).map((q: any) => (
              <div
                key={q.key}
                className="flex items-center gap-3 py-1.5 border-b last:border-0"
              >
                <span
                  className={`grid h-6 w-6 place-items-center rounded-md ${q.level === "ok" ? "text-success" : q.level === "bad" ? "text-destructive" : q.level === "warn" ? "text-warning" : "text-muted-foreground"}`}
                >
                  {q.level === "ok" ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : q.level === "bad" ? (
                    <AlertTriangle className="h-4 w-4" />
                  ) : (
                    <Circle className="h-4 w-4" />
                  )}
                </span>
                <span className="text-sm flex-1">{q.label}</span>
                {(q.sample?.length ?? 0) > 0 && (
                  <span className="text-xs text-muted-foreground truncate max-w-[40%]">
                    {q.sample.join(", ")}
                  </span>
                )}
                <Badge
                  variant={q.count ? levelBadge[q.level] : "muted"}
                  className="num"
                >
                  {q.count}
                </Badge>
              </div>
            ))}
            {isLoading && (
              <p className="text-xs text-muted-foreground">กำลังตรวจสอบ…</p>
            )}
          </CardContent>
        </Card>

        <Card className="xl:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Activity className="h-4 w-4" /> ระบบนำเข้า &amp; ทางลัดผู้ดูแล
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {[
              ["บัญชีที่กำลังใช้งาน", c.activeUsers, "/settings"],
              ["บัญชีที่พักใช้งาน", c.archivedUsers, "/settings"],
              ["บทบาททั้งหมด", c.roles, "/roles"],
              ["งานนำเข้าข้อมูลทั้งหมด", imp.total, "/master"],
              ["Import ล้มเหลว/บางส่วน", imp.failed, "/master"],
            ].map(([l, v, href]: any) => (
              <div
                key={l}
                className="flex items-center justify-between border-b last:border-0 py-1.5"
              >
                <span className="text-muted-foreground">{l}</span>
                <button
                  onClick={() => router.push(href)}
                  className={`num font-semibold hover:underline ${v ? "text-foreground" : "text-muted-foreground/60"}`}
                >
                  {fmt(v ?? 0)}
                </button>
              </div>
            ))}
            <div className="pt-1 text-xs text-muted-foreground">
              {imp.lastImport ? (
                <>
                  นำเข้าล่าสุด:{" "}
                  <span className="text-foreground">
                    {imp.lastImport.fileName}
                  </span>{" "}
                  · {imp.lastImport.status} · สำเร็จ {imp.lastImport.okRows} /
                  error {imp.lastImport.errorRows}
                </>
              ) : (
                "ยังไม่มีการนำเข้าข้อมูล"
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid xl:grid-cols-12 gap-4">
        <Card className="xl:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Boxes className="h-4 w-4" /> ข้อมูลหลัก (Master Data)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                ["สินค้า", c.products],
                ["หน่วยนับ", c.units],
                ["หมวดหมู่", c.categories],
                ["ซัพพลายเออร์", c.suppliers],
                ["สาขา", c.outlets],
                ["แฟรนไชส์ซี", c.franchisees],
                ["บทบาท", c.roles],
                ["ผู้ใช้", c.users],
                ["บันทึกทั้งหมด", c.totalMaster],
              ].map(([l, v]: any) => (
                <div key={l} className="rounded-lg border p-2.5">
                  <div className="text-lg font-semibold num">{fmt(v ?? 0)}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {l}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="xl:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Users className="h-4 w-4" /> ผู้ใช้ &amp; กิจกรรมล่าสุด
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {(d?.access?.byRole ?? []).map((r: any) => (
                <span
                  key={r.role}
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs"
                >
                  <span className="text-muted-foreground">
                    {r.role.replace("_", " ")}
                  </span>
                  <span className="num font-semibold">{r.users}</span>
                </span>
              ))}
            </div>
            {d?.access?.usersNoOutlet > 0 && (
              <div className="text-xs text-warning flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5" /> มีผู้ใช้{" "}
                {d.access.usersNoOutlet} คนที่บทบาทต้องผูกสาขาแต่ยังไม่ได้กำหนด
              </div>
            )}
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>เวลา</TableHead>
                  <TableHead>ผู้ใช้</TableHead>
                  <TableHead>การกระทำ</TableHead>
                  <TableHead>โมดูล</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(d?.audit ?? []).map((a: any) => (
                  <TableRow key={a.id}>
                    <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                      {dt(a.at)}
                    </TableCell>
                    <TableCell>{a.user}</TableCell>
                    <TableCell>
                      <Badge variant="secondary">{a.action}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {a.entity}
                    </TableCell>
                  </TableRow>
                ))}
                {(d?.audit ?? []).length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={4}
                      className="text-center text-muted-foreground py-6"
                    >
                      ยังไม่มีกิจกรรม
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
