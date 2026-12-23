"use client";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useState } from "react";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { useQueryStatus } from "@/components/QueryStatus";
import { useConfirm } from "@/components/confirm";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import Link from "next/link";

type Row = {
  id: string;
  outletId?: string;
  code: string;
  group: string;
  kind: string;
  owner: string;
  actor?: string;
  place?: string;
  date: string;
  impact: string;
  result?: string;
};
const groups = {
  pending: "รอฉันอนุมัติ",
  receiving: "อนุมัติแล้วรอรับ",
  transit: "ระหว่างจัดส่ง",
  cash: "กะรอตรวจสอบ",
  history: "ประวัติ",
};
export function WorkQueue() {
  const outlet = useOutlet(),
    qc = useQueryClient(),
    confirm = useConfirm();
  const { data: session } = useSession();
  const role = session?.user?.roleName ?? "";
  const perms = session?.user?.permissions ?? [];
  const can = (p: string) => perms.includes(p);
  const [selected, select] = useState("pending");
  const visibleGroups = Object.entries(groups).filter(([key]) => {
    if (!session) return true;
    if (key === "receiving") return can("purchase.read");
    if (key === "transit") return can("dispatch.read");
    if (key === "cash") return can("shift.read") && role !== "CASHIER";
    return true;
  });
  const query = useQuery({
    queryKey: ["work", outlet],
    queryFn: () =>
      api<Row[]>(
        "/work" + (outlet ? "?outletId=" + encodeURIComponent(outlet) : ""),
      ),
    refetchInterval: 30000,
    staleTime: 0,
  });
  const status = useQueryStatus([query]);
  const act = useMutation({
    mutationFn: ({ row, reject }: { row: Row; reject: boolean }) => {
      if (row.kind === "po")
        return api("/purchase-orders/" + row.id + "/approve", {
          method: "PATCH",
        });
      if (row.kind === "sr")
        return api(
          "/stock-requests/" + row.id + (reject ? "/reject" : "/convert"),
          { method: "POST", body: "{}" },
        );
      return api("/shifts", {
        method: "POST",
        body: JSON.stringify({
          outletId: row.outletId,
          action: "approve",
          id: row.id,
        }),
      });
    },
    onSuccess: () => toast.success("บันทึกผลแล้ว"),
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries(),
  });
  async function decide(row: Row, reject = false) {
    if (
      await confirm({
        title: (reject ? "ปฏิเสธ " : "อนุมัติ ") + row.code,
        description:
          row.owner +
          " · " +
          row.impact +
          (row.kind === "sr" && !reject ? " · สร้างใบจัดส่งเต็มจำนวน" : ""),
        confirmText: "ยืนยัน",
      })
    )
      act.mutate({ row, reject });
  }
  if (status.blocked) return status.notice;
  const rows = query.data ?? [],
    list = rows.filter((r) => r.group === selected);
  return (
    <section className="border bg-card rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="font-semibold">งานและการอนุมัติ</h2>
        <Link className="text-primary text-sm" href="/notifications">
          การแจ้งเตือน
        </Link>
      </div>
      {status.notice}
      <div className="flex flex-wrap gap-2">
        {visibleGroups.map(([key, label]) => (
          <Button
            key={key}
            size="sm"
            variant={selected === key ? "default" : "outline"}
            aria-pressed={selected === key}
            onClick={() => select(key)}
          >
            {label} · {rows.filter((r) => r.group === key).length}
          </Button>
        ))}
      </div>
      <div className="max-h-64 overflow-auto divide-y">
        {!list.length && (
          <p className="text-muted-foreground text-sm py-3">ไม่มีรายการในกลุ่มนี้</p>
        )}
        {list.map((r) => (
          <div
            className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
            key={r.id}
          >
            <div>
              <b>{r.code}</b> · {r.place} {r.owner} ·{" "}
              {new Date(r.date).toLocaleString("th-TH", {
                timeZone: "Asia/Bangkok",
              })}
              <p className="text-muted-foreground">
                {r.impact} {selected !== "pending" && r.result} {r.actor}
              </p>
            </div>
            {selected === "pending" ? (
              <div className="flex gap-2">
                {r.kind === "sr" && (
                  <Button
                    disabled={act.isPending}
                    variant="outline"
                    size="sm"
                    onClick={() => decide(r, true)}
                  >
                    ปฏิเสธ
                  </Button>
                )}
                <Button
                  size="sm"
                  disabled={act.isPending}
                  onClick={() => decide(r)}
                >
                  อนุมัติ
                </Button>
              </div>
            ) : (
              r.kind !== "shift" && (
                <Link
                  className="text-primary"
                  href={
                    (r.kind === "po"
                      ? "/receiving"
                      : r.kind === "do"
                        ? "/dispatch"
                        : "/stock-requests") +
                    "?doc=" +
                    encodeURIComponent(r.code)
                  }
                >
                  เปิดเอกสาร
                </Link>
              )
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
