"use client";
import { useQuery } from "@tanstack/react-query";
import { useQueryStatus } from "@/components/QueryStatus";
import { financeColumns } from "@/lib/financeColumns";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { api } from "@/lib/client";
import { bath } from "@/lib/utils";
import { Warehouse } from "lucide-react";

export function FinanceTable({ period }: { period: string }) {
  const query = useQuery({
    queryKey: ["finance", period],
    queryFn: () => api<any[]>("/reports/finance" + period),
  });
  const mineQuery = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
  });
  const state = useQueryStatus([query]);
  if (state.blocked) return state.notice;

  const dcNames = new Set(
    (mineQuery.data?.outlets ?? [])
      .filter((o: any) => o.type === "DISTRIBUTION_CENTER")
      .map((o: any) => o.name),
  );
  const allRows = (query.data ?? []) as any[];
  const storeRows = allRows.filter((r) => !dcNames.has(r.name));
  const dcRows = allRows.filter((r) => dcNames.has(r.name));

  return (
    <div className="space-y-4">
      {storeRows.length > 0 && (
        <section className="bg-card p-4 border rounded-xl space-y-3">
          {state.notice}
          <h2 className="font-semibold">กระทบยอดรายสาขา</h2>
          <Table>
            <TableHeader>
              <TableRow>
                {Object.values(financeColumns).map((name) => (
                  <TableHead className="whitespace-nowrap" key={name}>
                    {name}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {storeRows.map((r: any, i: number) => (
                <TableRow key={i}>
                  {Object.keys(financeColumns).map((k) => (
                    <TableCell className="whitespace-nowrap" key={k}>
                      {k === "name" ? r[k] : r[k] === null ? "—" : bath(r[k])}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-xs text-muted-foreground">
            ยอดสุทธิรวมขายส่งแล้ว ยอดยกเลิกนับตามวันขาย ผลต่างเงินสดนับตามวันปิดกะ
            ต้นทุนบิลเก่าที่ไม่มีล็อตใช้ราคาอ้างอิงปัจจุบัน กำไรยังไม่หักค่าธรรมเนียมประมาณการ
          </p>
        </section>
      )}
      {dcRows.length > 0 && (
        <section className="bg-card p-4 border rounded-xl space-y-3">
          <div className="flex items-center gap-2">
            <Warehouse className="h-4 w-4 text-muted-foreground" />
            <h2 className="font-semibold">สรุปต้นทุนคลังกลาง (Cost Center)</h2>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="whitespace-nowrap">คลังกลาง</TableHead>
                <TableHead className="text-right whitespace-nowrap">
                  ของเสียคลัง
                </TableHead>
                <TableHead className="text-right whitespace-nowrap">
                  รายจ่ายคลัง
                </TableHead>
                <TableHead className="text-right whitespace-nowrap">
                  ต้นทุนสุทธิ
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dcRows.map((r: any, i: number) => (
                <TableRow key={i}>
                  <TableCell className="font-medium whitespace-nowrap">
                    {r.name}
                  </TableCell>
                  <TableCell className="text-right num whitespace-nowrap">
                    {bath(r.waste)}
                  </TableCell>
                  <TableCell className="text-right num whitespace-nowrap">
                    {bath(r.expenses)}
                  </TableCell>
                  <TableCell className="text-right num font-medium whitespace-nowrap">
                    {bath(Number(r.waste ?? 0) + Number(r.expenses ?? 0))}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-xs text-muted-foreground">
            คลังกลางไม่มีการขายปลีกหรือกะเงินสดหน้าร้าน จึงแสดงแยกจากตารางกระทบยอดสาขา
          </p>
        </section>
      )}
    </div>
  );
}
