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
export function FinanceTable({ period }: { period: string }) {
  const query = useQuery({
    queryKey: ["finance", period],
    queryFn: () => api("/reports/finance" + period),
  });
  const state = useQueryStatus([query]);
  if (state.blocked) return state.notice;
  return (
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
          {query.data.map((r: any, i: number) => (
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
  );
}
