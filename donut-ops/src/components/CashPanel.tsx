"use client";
import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Wallet, History, Settings2 } from "lucide-react";
import { api } from "@/lib/client";
import { bath } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  extraActions,
}: {
  outletId: string;
  data?: { active: Shift | null; history: RecordRow[] };
  extraActions?: ReactNode;
}) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [mode, setMode] = useState("in");
  const [open, setOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const active = data?.active;

  const save = useMutation({
    mutationFn: (body: object) =>
      api("/shifts", {
        method: "POST",
        body: JSON.stringify({ ...body, outletId }),
      }),
    onSuccess: (_res, vars: any) => {
      setAmount("");
      setNote("");
      setMode("in");
      if (vars.action === "close") setOpen(false);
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

  const historyList = !!data?.history.length && (
    <div className="space-y-1 max-h-60 overflow-auto">
      {data.history.map((r) => (
        <div
          key={r.id}
          className="flex flex-wrap gap-2 items-center justify-between border-t py-2 text-xs"
        >
          <div>
            <div className="font-medium">
              {new Date(r.closedAt).toLocaleString("th-TH")} · {r.cashier}
            </div>
            <div className="text-muted-foreground num">
              ควรมี {bath(r.expected)} · นับได้ {bath(+r.counted)} ·{" "}
              <span
                className={
                  r.variance ? "text-destructive font-semibold" : "font-medium"
                }
              >
                ส่วนต่าง {bath(r.variance)}
              </span>
            </div>
          </div>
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
          ) : (
            <Badge variant={r.approvedAt ? "secondary" : "outline"}>
              {r.approvedAt ? "อนุมัติแล้ว" : "รอผู้จัดการ"}
            </Badge>
          )}
        </div>
      ))}
    </div>
  );

  // When no shift is open, display a clear friendly prompt to open the shift first
  if (!active) {
    return (
      <div className="rounded-xl border border-warning/40 bg-warning/5 p-4 lg:col-span-12 space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning">
              <Wallet className="h-4 w-4" />
            </div>
            <div>
              <strong className="text-base">เปิดกะขาย</strong>
              <p className="text-xs text-muted-foreground">
                ระบุเงินทอนตั้งต้นในลิ้นชักเพื่อเริ่มขายและรับเงิน
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="w-44 bg-background"
              type="number"
              min="0"
              step="0.01"
              value={amount}
              placeholder="เงินตั้งต้น (บาท)"
              onChange={(e) => setAmount(e.target.value)}
            />
            <Button
              disabled={!data || save.isPending || !amount || +amount < 0}
              onClick={() =>
                submit("เปิดกะ " + bath(+amount) + "?", {
                  action: "open",
                  amount: +amount,
                  note,
                })
              }
            >
              เปิดกะ
            </Button>
            {!!data?.history.length && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setHistoryOpen(true)}
              >
                <History className="h-4 w-4 mr-1.5" />
                ประวัติกะ
              </Button>
            )}
            {extraActions}
          </div>
        </div>

        <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>ประวัติปิดกะและการอนุมัติ</DialogTitle>
            </DialogHeader>
            {historyList}
          </DialogContent>
        </Dialog>
      </div>
    );
  }

  // When a shift is active, show a compact, unobtrusive status bar
  return (
    <div className="rounded-xl border bg-card px-4 py-2.5 lg:col-span-12 text-sm">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-success shrink-0" />
          <strong>กะปัจจุบัน</strong>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground num">
          <span>
            ตั้งต้น <b className="text-foreground">{bath(+active.opening)}</b>
          </span>
          <span>
            สด <b className="text-foreground">{bath(active.cash)}</b>
          </span>
          <span>
            โอน <b className="text-foreground">{bath(active.transfer)}</b>
          </span>
          <span>
            บัตร <b className="text-foreground">{bath(active.card)}</b>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          <div className="rounded-lg bg-muted px-3 py-1 text-xs num">
            เงินในลิ้นชัก{" "}
            <strong className="text-foreground text-sm ml-1">
              {bath(active.expected)}
            </strong>
          </div>
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            <Settings2 className="h-4 w-4 mr-1.5" />
            จัดการกะ
          </Button>
          {extraActions}
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>จัดการกะปัจจุบัน</DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs num">
            <div className="rounded-lg border p-2.5">
              <div className="text-muted-foreground">ตั้งต้น</div>
              <div className="font-semibold text-sm mt-0.5">
                {bath(+active.opening)}
              </div>
            </div>
            <div className="rounded-lg border p-2.5">
              <div className="text-muted-foreground">ขายสด</div>
              <div className="font-semibold text-sm mt-0.5">
                {bath(active.cash)}
              </div>
            </div>
            <div className="rounded-lg border p-2.5">
              <div className="text-muted-foreground">โอน</div>
              <div className="font-semibold text-sm mt-0.5">
                {bath(active.transfer)}
              </div>
            </div>
            <div className="rounded-lg border p-2.5">
              <div className="text-muted-foreground">บัตร</div>
              <div className="font-semibold text-sm mt-0.5">
                {bath(active.card)}
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-muted px-3 py-2 flex items-center justify-between text-sm">
            <span className="text-muted-foreground">เงินในลิ้นชักที่ควรมี</span>
            <strong className="text-base num">{bath(active.expected)}</strong>
          </div>

          <div className="space-y-3 border-t pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="เลือกรายการจัดการกะ"
                className="rounded-md border bg-background px-3 py-2 text-sm h-10"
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
              <Input
                className="flex-1 min-w-[140px]"
                type="number"
                min="0"
                step="0.01"
                value={amount}
                placeholder={entry ? "จำนวนเงิน" : "เงินที่นับได้"}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            {entry && (
              <Input
                value={note}
                placeholder="ระบุเหตุผล (เช่น เติมเงินทอน, จ่ายค่าน้ำแข็ง)"
                onChange={(e) => setNote(e.target.value)}
              />
            )}
            <Button
              className="w-full"
              variant={mode === "close" ? "destructive" : "default"}
              disabled={
                !data ||
                save.isPending ||
                !amount ||
                +amount < 0 ||
                !!(entry && (!note.trim() || !+amount))
              }
              onClick={() =>
                submit(
                  (entry
                    ? mode === "in"
                      ? "เงินเข้า"
                      : "เงินออก"
                    : "ปิดกะด้วยยอดนับจริง") +
                    " " +
                    bath(+amount) +
                    "?",
                  {
                    action: entry ? "entry" : "close",
                    amount: +amount,
                    note,
                    id: active.id,
                    direction: mode,
                  },
                )
              }
            >
              {entry ? "บันทึก" : "ปิดกะ"}
            </Button>
          </div>

          {!!active.entries.length && (
            <div className="border-t pt-3 space-y-1.5 text-xs">
              <div className="font-medium text-muted-foreground">
                รายการเงินเข้า/ออกในกะนี้
              </div>
              {active.entries.map((e) => (
                <div
                  key={e.id}
                  className="flex justify-between items-center py-1 border-b last:border-b-0"
                >
                  <span>{e.note}</span>
                  <span className="font-medium num">{bath(+e.amount)}</span>
                </div>
              ))}
            </div>
          )}

          {!!data?.history.length && (
            <details className="border-t pt-3 text-xs">
              <summary className="cursor-pointer font-medium text-muted-foreground mb-2">
                ประวัติปิดกะและการอนุมัติ (ล่าสุด 20 กะ)
              </summary>
              {historyList}
            </details>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
