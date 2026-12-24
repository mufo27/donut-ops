"use client";
import { queryFailure } from "@/components/QueryStatus";
import { PageHeader } from "@/components/PageHeader";
import { useState } from "react";
import { Card } from "@/components/ui/card";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { History } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { dt } from "@/lib/utils";
import { usePagination, Pager } from "@/components/Pager";
import { SearchInput, useSearch } from "@/components/Search";

const actionVariant: Record<string, any> = {
  CREATE: "success",
  UPDATE: "secondary",
  DELETE: "destructive",
  APPROVE: "warning",
  RECEIVE: "muted",
  LOGIN: "muted",
};

export default function AuditPage() {
  const [entity, setEntity] = useState("");
  const dataQueryState = useQuery({
    queryKey: ["audit-logs"],
    queryFn: () => api("/audit-logs"),
  });
  const { data, isLoading } = dataQueryState;
  const all = (data ?? []) as any[];
  const base = entity ? all.filter((r) => r.entity === entity) : all;
  const search = useSearch(base);
  const rows = search.rows;
  const pg = usePagination(rows, 15, search.q);
  const entities = [
    ...new Set(all.map((r) => r.entity).filter(Boolean)),
  ] as string[];

  const failure = queryFailure([dataQueryState]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          <p className="text-sm text-muted-foreground mt-1">
            Audit log — ใครทำอะไร เมื่อไร (ตรวจสอบ/trace)
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <SearchInput
            value={search.q}
            onChange={search.setQ}
            placeholder="ค้นหาผู้ใช้/การกระทำ/รหัส…"
            className="w-60"
          />
          <Select value={entity} onValueChange={setEntity}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="ทุกโมดูล" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">ทุกโมดูล</SelectItem>
              {entities.map((e) => (
                <SelectItem key={e} value={e}>
                  {e}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <Card>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>เวลา</TableHead>
              <TableHead>ผู้ใช้</TableHead>
              <TableHead>การกระทำ</TableHead>
              <TableHead>โมดูล</TableHead>
              <TableHead>รหัส</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(pg.slice as any[]).map((a) => (
              <TableRow key={a.id}>
                <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                  {dt(a.createdAt)}
                </TableCell>
                <TableCell>{a.user ?? "ระบบ"}</TableCell>
                <TableCell>
                  <Badge variant={actionVariant[a.action] ?? "secondary"}>
                    {a.action}
                  </Badge>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {a.entity}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs font-mono">
                  {a.entityId ?? "—"}
                  {a.reason && (
                    <div className="text-xs text-muted-foreground">
                      {a.reason}
                    </div>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {!isLoading && base.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={5}
                  className="text-center text-muted-foreground py-8"
                >
                  ยังไม่มีกิจกรรม
                </TableCell>
              </TableRow>
            )}
            {!isLoading && base.length > 0 && rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={5}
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
    </div>
  );
}
