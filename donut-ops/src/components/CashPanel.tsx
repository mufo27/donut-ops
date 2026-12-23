"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { api } from "@/lib/client";
import { bath } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useConfirm } from "@/components/confirm";

type Shift = {
  id: string;
  opening: string;
  expected: number;
  cash: number;
  transfer: number;
  card: number;
  entries: { id: string; amount: string; note: string }[];
};
type RecordRow = Shift & {
  cashier: string;
  closedAt: string;
  variance: number;
  counted: string;
  canApprove: boolean;
  approvedAt: string | null;
};
export function CashPanel({
  outletId,
  data,
}: {
  outletId: string;
  data?: { active: Shift | null; history: RecordRow[] };
}) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState("in");
  const active = data?.active;
  const save = useMutation({
    mutationFn: (body: object) =>
      api("/shifts", {
        method: "POST",
        body: JSON.stringify({ ...body, outletId }),
      }),
    onSuccess: () => {
      setAmount("");
      setNote("");
      setMode("in");
      toast.success("บันทึกกะแล้ว");
    },
    onError: (e: Error) => toast.error(e.message),
    onSettled: () => qc.invalidateQueries({ queryKey: ["shifts"] }),
  });
  const submit = async (title: string, body: object) => {
    if (
      await confirm({
        title,
        description: "ตรวจสอบข้อมูลก่อนบันทึก",
        confirmText: "ยืนยัน",
      })
    )
      save.mutate(body);
  };
  const entry = active && mode !== "close";
  return (
    <div className="rounded-xl border bg-card p-4 lg:col-span-12 space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-4">
        <strong>{active ? "กะปัจจุบัน" : "เปิดกะขาย"}</strong>
        {active && (
          <>
            <span>ตั้งต้น {bath(+active.opening)}</span>
            <span>ขายสด {bath(active.cash)}</span>
            <span>โอน {bath(active.transfer)}</span>
            <span>บัตร {bath(active.card)}</span>
            <strong className="ml-auto">
              เงินในลิ้นชัก {bath(active.expected)}
            </strong>
          </>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {active && (
          <select
            className="rounded-md border bg-background p-2"
            value={mode}
            onChange={(e) => {
              setMode(e.target.value);
              setAmount("");
            }}
          >
            <option value="in">เงินเข้า</option>
            <option value="out">เงินออก</option>
            <option value="close">ปิดกะ</option>
          </select>
        )}
        <Input
          className="w-44"
          type="number"
          min="0"
          step="0.01"
          value={amount}
          placeholder={
            !active ? "เงินตั้งต้น (บาท)" : entry ? "จำนวนเงิน" : "เงินที่นับได้"
          }
          onChange={(e) => setAmount(e.target.value)}
        />
        {entry && (
          <Input
            className="w-56"
            value={note}
            placeholder="ระบุเหตุผล"
            onChange={(e) => setNote(e.target.value)}
          />
        )}
        <Button
          disabled={
            !data ||
            save.isPending ||
            !amount ||
            +amount < 0 ||
            !!(entry && (!note.trim() || !+amount))
          }
          onClick={() =>
            submit(
              (!active
                ? "เปิดกะ"
                : entry
                  ? mode === "in"
                    ? "เงินเข้า"
                    : "เงินออก"
                  : "ปิดกะด้วยยอดนับจริง") +
                " " +
                bath(+amount) +
                "?",
              {
                action: !active ? "open" : entry ? "entry" : "close",
                amount: +amount,
                note,
                id: active?.id,
                direction: mode,
              },
            )
          }
        >
          {!active ? "เปิดกะ" : entry ? "บันทึก" : "ปิดกะ"}
        </Button>
      </div>
      {active?.entries.map((e) => (
        <div key={e.id}>
          {e.note} · {bath(+e.amount)}
        </div>
      ))}
      {!!data?.history.length && (
        <details>
          <summary className="cursor-pointer text-muted-foreground">
            ประวัติปิดกะและการอนุมัติ (ล่าสุด 20 กะ)
          </summary>
          {data.history.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap gap-3 items-center border-t py-2"
            >
              <span>
                {new Date(r.closedAt).toLocaleString("th-TH")} · {r.cashier}
              </span>
              <span>
                ควรมี {bath(r.expected)} · นับได้ {bath(+r.counted)}
              </span>
              <strong className={r.variance ? "text-destructive" : ""}>
                ส่วนต่าง {bath(r.variance)}
              </strong>
              {r.canApprove ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={save.isPending}
                  onClick={() =>
                    submit("อนุมัติส่วนต่าง " + bath(r.variance) + "?", {
                      action: "approve",
                      id: r.id,
                    })
                  }
                >
                  อนุมัติ
                </Button>
              ) : r.approvedAt ? (
                "อนุมัติแล้ว"
              ) : (
                "รอผู้จัดการ"
              )}
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
