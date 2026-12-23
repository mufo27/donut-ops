"use client";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";
import { bath, dt } from "@/lib/utils";
import { CheckCircle2, Clock, FileX2, MapPin } from "lucide-react";

type OutletMeta = {
  id: string;
  name: string;
  type: string;
  region: string | null;
};

export function RegionSummaryTable({
  financeRows,
  outlets,
}: {
  financeRows: any[];
  outlets: OutletMeta[];
}) {
  const outletByName = new Map(outlets.map((o) => [o.name, o]));
  const map = new Map<
    string,
    {
      region: string;
      branches: number;
      revenue: number;
      cost: number;
      waste: number;
      expenses: number;
      variance: number;
      profit: number;
    }
  >();

  for (const r of financeRows) {
    const meta = outletByName.get(r.name);
    if (meta?.type === "DISTRIBUTION_CENTER") continue;
    const region = meta?.region?.trim() || "ไม่ระบุเขต";
    const cur = map.get(region) ?? {
      region,
      branches: 0,
      revenue: 0,
      cost: 0,
      waste: 0,
      expenses: 0,
      variance: 0,
      profit: 0,
    };
    cur.branches += 1;
    cur.revenue += Number(r.revenue ?? 0);
    cur.cost += Number(r.cost ?? 0);
    cur.waste += Number(r.waste ?? 0);
    cur.expenses += Number(r.expenses ?? 0);
    cur.variance += Number(r.variance ?? 0);
    cur.profit += Number(r.profit ?? 0);
    map.set(region, cur);
  }

  const rows = Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
  if (rows.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm flex items-center gap-2">
          <MapPin className="h-4 w-4 text-muted-foreground" />
          เปรียบเทียบผลงานรายเขต
        </CardTitle>
      </CardHeader>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>เขต</TableHead>
            <TableHead className="text-right">สาขา</TableHead>
            <TableHead className="text-right">ยอดสุทธิ</TableHead>
            <TableHead className="text-right">ต้นทุนขาย</TableHead>
            <TableHead className="text-right">ของเสีย</TableHead>
            <TableHead className="text-right">รายจ่าย</TableHead>
            <TableHead className="text-right">เงินขาดเกิน</TableHead>
            <TableHead className="text-right">กำไรดำเนินงาน</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.region}>
              <TableCell className="font-medium">เขต{r.region}</TableCell>
              <TableCell className="text-right num">{r.branches}</TableCell>
              <TableCell className="text-right num">
                {bath(r.revenue)}
              </TableCell>
              <TableCell className="text-right num">{bath(r.cost)}</TableCell>
              <TableCell className="text-right num">{bath(r.waste)}</TableCell>
              <TableCell className="text-right num">
                {bath(r.expenses)}
              </TableCell>
              <TableCell
                className={`text-right num ${
                  r.variance < 0
                    ? "text-destructive"
                    : r.variance > 0
                      ? "text-success"
                      : "text-muted-foreground"
                }`}
              >
                {bath(r.variance)}
              </TableCell>
              <TableCell className="text-right num font-medium">
                {bath(r.profit)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );
}

export function AccountantShiftVoidPanels({
  shifts,
  voidSales,
  scopeText,
}: {
  shifts: any[];
  voidSales: any[];
  scopeText: string;
}) {
  const router = useRouter();
  const topShifts = shifts.slice(0, 5);
  const topVoids = voidSales.slice(0, 5);

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm flex items-center gap-2">
            <Clock className="h-4 w-4 text-muted-foreground" />
            กะที่ปิดล่าสุด ({scopeText})
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/shifts")}
          >
            ดูทั้งหมด
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {topShifts.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-success" />
              ยังไม่มีกะที่ปิดแล้ว
            </p>
          ) : (
            topShifts.map((s) => {
              const v = Number(s.variance ?? 0);
              return (
                <div
                  key={s.id}
                  className="flex items-center justify-between border-b last:border-0 py-2 text-sm gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium truncate">
                      {s.outlet ?? "—"} · {s.cashier ?? "—"}
                    </div>
                    <div className="text-xs text-muted-foreground num">
                      {s.closedAt ? dt(s.closedAt) : "—"} · นับจริง{" "}
                      {bath(Number(s.counted ?? 0))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs num font-medium ${
                        v < 0
                          ? "text-destructive"
                          : v > 0
                            ? "text-success"
                            : "text-muted-foreground"
                      }`}
                    >
                      {bath(v)}
                    </span>
                    <Badge variant={s.approvedAt ? "success" : "warning"}>
                      {s.approvedAt ? "อนุมัติแล้ว" : "รออนุมัติ"}
                    </Badge>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3 flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-sm flex items-center gap-2">
            <FileX2 className="h-4 w-4 text-muted-foreground" />
            บิลยกเลิก (VOID) ล่าสุด
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/sales")}
          >
            ดูทั้งหมด
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {topVoids.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-success" />
              ไม่มีบิลยกเลิกในช่วงล่าสุด
            </p>
          ) : (
            topVoids.map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between border-b last:border-0 py-2 text-sm gap-2"
              >
                <div className="min-w-0">
                  <div className="font-medium num">{o.code}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {o.outlet ?? "—"} · {o.cashier ?? "—"} · {dt(o.createdAt)}
                  </div>
                </div>
                <span className="num text-destructive font-medium shrink-0">
                  {bath(Number(o.total))}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
