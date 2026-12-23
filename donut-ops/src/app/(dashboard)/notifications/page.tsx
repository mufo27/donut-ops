"use client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Bell,
  CheckCheck,
  Package,
  AlertTriangle,
  Boxes,
  TrendingUp,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { dt } from "@/lib/utils";
import { toast } from "sonner";
import { useState } from "react";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";
import { SearchInput, useSearch } from "@/components/Search";

const META: Record<string, { icon: any; label: string; v: any }> = {
  LOW_STOCK: { icon: Boxes, label: "ใกล้หมด", v: "warning" },
  EXPIRING: { icon: AlertTriangle, label: "ใกล้หมดอายุ", v: "destructive" },
  DO_PENDING: { icon: Package, label: "ส่งสินค้าค้าง", v: "secondary" },
  PO_PENDING: { icon: Package, label: "รออนุมัติ", v: "secondary" },
  FORECAST: { icon: TrendingUp, label: "พยากรณ์", v: "success" },
};

export default function NotificationsPage() {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [onlyUnread, setOnlyUnread] = useState(false);
  const { data, isLoading } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api("/notifications"),
  });
  const all = (data ?? []) as any[];
  const base = onlyUnread ? all.filter((n) => !n.read) : all;
  const search = useSearch(base, (n: any) => `${n.title} ${n.body}`);
  const rows = search.rows;
  const pg = usePagination(rows, 15, search.q);
  const unreadCount = all.filter((n) => !n.read).length;
  const readAll = useMutation({
    mutationFn: () =>
      api("/notifications/read-all", { method: "POST", body: "{}" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["unread-count"] });
      toast.success("ทำเครื่องหมายอ่านทั้งหมดแล้ว");
    },
  });
  const readOne = useMutation({
    mutationFn: (id: string) =>
      api(`/notifications/${id}/read`, { method: "POST", body: "{}" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["notifications"] });
      qc.invalidateQueries({ queryKey: ["unread-count"] });
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">การแจ้งเตือน</h1>
          <p className="text-sm text-muted-foreground mt-1">
            ระบบเตือนอัตโนมัติ (สต๊อก/หมดอายุ/ส่งสินค้าค้าง)
          </p>
        </div>
        <div className="flex items-center gap-2">
          <SearchInput
            value={search.q}
            onChange={search.setQ}
            placeholder="ค้นหาการแจ้งเตือน…"
            className="w-52"
          />
          <Button
            variant={onlyUnread ? "default" : "outline"}
            onClick={() => setOnlyUnread(!onlyUnread)}
          >
            ยังไม่อ่าน{" "}
            {unreadCount > 0 && (
              <Badge variant="secondary" className="ml-1.5">
                {unreadCount}
              </Badge>
            )}
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              const ok = await confirm({
                title: "ทำเครื่องหมายอ่านทั้งหมด?",
                description: "การแจ้งเตือนที่ยังไม่อ่านทั้งหมดจะถูกระบุว่าอ่านแล้ว",
                confirmText: "อ่านทั้งหมด",
              });
              if (ok) readAll.mutate();
            }}
          >
            <CheckCheck /> อ่านทั้งหมด
          </Button>
        </div>
      </div>
      <Card>
        <CardContent className="p-0">
          {isLoading && (
            <p className="p-8 text-center text-muted-foreground text-sm">
              กำลังโหลด…
            </p>
          )}
          {!isLoading && base.length === 0 && (
            <div className="p-12 text-center text-muted-foreground">
              <Bell className="h-6 w-6 mx-auto mb-2 opacity-50" />
              ไม่มีการแจ้งเตือน
            </div>
          )}
          {!isLoading && base.length > 0 && rows.length === 0 && (
            <div className="p-12 text-center text-muted-foreground">
              <Bell className="h-6 w-6 mx-auto mb-2 opacity-50" />
              ไม่พบการแจ้งเตือนที่ตรงกับคำว่า “{search.q}”
            </div>
          )}
          <div className="divide-y">
            {pg.slice.map((n: any) => {
              const m = META[n.type] ?? {
                icon: Bell,
                label: n.type,
                v: "muted",
              };
              const Icon = m.icon;
              return (
                <div
                  key={n.id}
                  className={`flex items-start gap-3 px-5 py-4 ${n.read ? "opacity-55" : ""}`}
                >
                  <span className="mt-0.5 grid h-9 w-9 place-items-center rounded-lg bg-muted">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{n.title}</span>
                      <Badge variant={m.v}>{m.label}</Badge>
                      {!n.read && (
                        <span className="h-2 w-2 rounded-full bg-brand-red" />
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground mt-0.5">
                      {n.body}
                    </p>
                    <p className="text-xs text-muted-foreground/70 mt-1">
                      {dt(n.createdAt)} ·{" "}
                      {n.channel === "LINE" ? "LINE" : "ในแอป"}
                    </p>
                  </div>
                  {!n.read && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        const ok = await confirm({
                          title: "ทำเครื่องหมายว่าอ่านแล้ว?",
                          description: "การแจ้งเตือนนี้จะถูกทำเครื่องหมายว่าอ่านแล้ว",
                          confirmText: "อ่านแล้ว",
                        });
                        if (ok) readOne.mutate(n.id);
                      }}
                    >
                      อ่านแล้ว
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
          <Pager
            page={pg.page}
            pages={pg.pages}
            total={pg.total}
            onPage={pg.setPage}
          />
        </CardContent>
      </Card>
    </div>
  );
}
