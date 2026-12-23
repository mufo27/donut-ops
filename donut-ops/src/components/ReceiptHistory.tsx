"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/client";
import { bath } from "@/lib/utils";
import { useQueryStatus } from "@/components/QueryStatus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm";

export function ReceiptHistory({
  outletId,
  code,
  select,
}: {
  outletId: string;
  code: string;
  select: (code: string) => void;
}) {
  const qc = useQueryClient(),
    confirm = useConfirm();
  const [reason, setReason] = useState("");
  const query = useQuery({
    queryKey: ["receipts", outletId],
    queryFn: () =>
      api("/sales?orderType=RETAIL&outletId=" + encodeURIComponent(outletId)),
  });
  const state = useQueryStatus([query]);
  const rows = query.data ?? [],
    bill = rows.find((r: any) => r.code === code);
  const cancel = useMutation({
    mutationFn: () =>
      api("/sales/" + bill.id + "/void", {
        method: "POST",
        body: JSON.stringify({ reason }),
      }),
    onError: (e: Error) => toast.error(e.message),
    onSuccess: () => {
      toast.success("ยกเลิกและคืนสินค้าเข้าล็อตเดิมแล้ว");
      select("");
      setReason("");
      qc.invalidateQueries();
    },
  });
  return (
    <div className="col-span-full">
      {state.notice}
      {!state.blocked && (
        <details className="rounded-xl border p-3 bg-card text-sm">
          <summary className="cursor-pointer">
            ประวัติบิลขายปลีก · {rows.length} รายการล่าสุด
          </summary>
          <div className="max-h-60 overflow-auto">
            {rows.map((r: any) => (
              <button
                key={r.id}
                className="flex flex-wrap justify-between gap-2 border-b w-full p-3 hover:bg-muted"
                onClick={() => {
                  setReason("");
                  select(r.code);
                }}
              >
                <span>
                  {r.code} · {r.cashier}
                </span>
                <b>{r.status === "VOID" ? "ยกเลิกแล้ว" : bath(r.total)}</b>
              </button>
            ))}
          </div>
        </details>
      )}
      <Dialog
        open={!!bill && !state.blocked}
        onOpenChange={(open) => {
          if (!open) select("");
        }}
      >
        <DialogContent>
          {bill && (
            <>
              <div id="receipt">
                <DialogTitle>ใบเสร็จ {bill.code}</DialogTitle>
                <p className="mt-2 text-sm">
                  {bill.outlet} · {bill.cashier} ·{" "}
                  {new Date(bill.createdAt).toLocaleString("th-TH", {
                    timeZone: "Asia/Bangkok",
                  })}
                </p>
                {bill.itemDetail.map((line: any, i: number) => (
                  <p className="flex justify-between border-b py-2" key={i}>
                    <span>
                      {line.name} × {line.qty}
                    </span>
                    {bath(line.qty * line.unitPrice)}
                  </p>
                ))}
                <p>ส่วนลด {bath(bill.discount)}</p>
                <b>
                  {bill.status === "VOID"
                    ? "ยกเลิกแล้ว"
                    : "สุทธิ " + bath(bill.total)}{" "}
                  · {bill.paymentMethod}
                </b>
              </div>
              <Button onClick={() => window.print()}>พิมพ์ใบเสร็จ</Button>
              {bill.canVoid && (
                <>
                  <Input
                    placeholder="ระบุเหตุผลยกเลิกบิล"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                  <Button
                    variant="destructive"
                    disabled={!reason.trim() || cancel.isPending}
                    onClick={async () => {
                      if (
                        await confirm({
                          title: "ยกเลิกบิล " + bill.code + "?",
                          description: reason + " · คืนสินค้าเข้าล็อตเดิม",
                          confirmText: "ยกเลิกบิล",
                          destructive: true,
                        })
                      )
                        cancel.mutate();
                    }}
                  >
                    ยกเลิกบิลและคืนสต๊อก
                  </Button>
                </>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
