"use client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Printer,
  Receipt,
  Search,
  AlertTriangle,
} from "lucide-react";
import { api } from "@/lib/client";
import { bath, fmt } from "@/lib/utils";
import { useQueryStatus } from "@/components/QueryStatus";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm";

type PaperWidth = "58" | "80";

export type LastPaymentInfo = {
  code: string;
  received: number;
  change: number;
};

const PAYMENT_LABELS: Record<string, string> = {
  CASH: "เงินสด",
  TRANSFER: "โอนเงิน / QR",
  CARD: "บัตรเครดิต",
};

const STORAGE_KEY = "branchflow-receipt-width";

export function ReceiptHistory({
  outletId,
  code,
  select,
  lastPayment,
}: {
  outletId: string;
  code: string;
  select: (code: string) => void;
  lastPayment?: LastPaymentInfo | null;
}) {
  const qc = useQueryClient(),
    confirm = useConfirm();
  const [reason, setReason] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [paper, setPaper] = useState<PaperWidth>("80");
  const [copied, setCopied] = useState(false);
  const [showVoid, setShowVoid] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === "58" || saved === "80") setPaper(saved);
    } catch {
      // ignore storage errors
    }
  }, []);

  const changePaper = (next: PaperWidth) => {
    setPaper(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    setShowVoid(false);
    setReason("");
    setCopied(false);
  }, [code]);

  const query = useQuery({
    queryKey: ["receipts", outletId],
    queryFn: () =>
      api("/sales?orderType=RETAIL&outletId=" + encodeURIComponent(outletId)),
  });
  const state = useQueryStatus([query]);
  const rows = query.data ?? [];
  const bill = rows.find((r: any) => r.code === code);
  const filteredRows = search.trim()
    ? rows.filter(
        (r: any) =>
          r.code?.toLowerCase().includes(search.toLowerCase()) ||
          r.cashier?.toLowerCase().includes(search.toLowerCase()),
      )
    : rows;

  useEffect(() => {
    if (!bill) return;
    document.documentElement.style.setProperty("--receipt-width", `${paper}mm`);
    const styleId = "branchflow-receipt-page-style";
    let el = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!el) {
      el = document.createElement("style");
      el.id = styleId;
      document.head.appendChild(el);
    }
    el.textContent = `@media print { @page { size: ${paper}mm auto; margin: 0; } }`;
    return () => {
      document.documentElement.style.removeProperty("--receipt-width");
      el?.remove();
    };
  }, [bill, paper]);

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
      setShowVoid(false);
      qc.invalidateQueries();
    },
  });

  const handleCopyCode = async () => {
    if (!bill?.code) return;
    try {
      await navigator.clipboard.writeText(bill.code);
      setCopied(true);
      toast.success(`คัดลอกเลขบิล ${bill.code} แล้ว`);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("ไม่สามารถคัดลอกเลขบิลได้");
    }
  };

  const totalQty = bill
    ? bill.itemDetail.reduce(
        (sum: number, line: any) => sum + Number(line.qty || 0),
        0,
      )
    : 0;
  const subtotal = bill
    ? Number.isFinite(Number(bill.subtotal))
      ? Number(bill.subtotal)
      : bill.itemDetail.reduce(
          (sum: number, line: any) =>
            sum + Number(line.qty || 0) * Number(line.unitPrice || 0),
          0,
        )
    : 0;
  const paymentInfo =
    bill && lastPayment && lastPayment.code === bill.code ? lastPayment : null;
  const paymentLabel = bill
    ? (PAYMENT_LABELS[bill.paymentMethod] ?? bill.paymentMethod)
    : "";

  return (
    <>
      {state.notice && <div className="w-full">{state.notice}</div>}
      {!state.blocked && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            setSearch("");
            setListOpen(true);
          }}
        >
          <Receipt className="h-4 w-4 mr-1.5" />
          ประวัติบิล
          {rows.length > 0 && (
            <Badge
              variant="secondary"
              className="ml-1.5 px-1.5 py-0 text-[11px]"
            >
              {rows.length}
            </Badge>
          )}
        </Button>
      )}

      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>ประวัติบิลขายปลีก ({rows.length} รายการล่าสุด)</DialogTitle>
          </DialogHeader>
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="ค้นหาเลขบิล หรือชื่อพนักงาน"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="max-h-[55vh] overflow-auto divide-y">
            {!filteredRows.length && (
              <p className="text-sm text-muted-foreground text-center py-6">
                ไม่พบบิลที่ค้นหา
              </p>
            )}
            {filteredRows.map((r: any) => (
              <button
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-2 w-full px-2 py-3 text-left text-sm hover:bg-muted rounded-md transition-colors"
                onClick={() => {
                  setReason("");
                  setListOpen(false);
                  select(r.code);
                }}
              >
                <div>
                  <div className="font-medium">{r.code}</div>
                  <div className="text-xs text-muted-foreground">
                    {r.cashier} ·{" "}
                    {new Date(r.createdAt).toLocaleString("th-TH", {
                      timeZone: "Asia/Bangkok",
                    })}
                  </div>
                </div>
                <div className="text-right">
                  {r.status === "VOID" ? (
                    <Badge variant="destructive">ยกเลิกแล้ว</Badge>
                  ) : (
                    <div className="space-y-0.5">
                      <b className="num block">{bath(r.total)}</b>
                      <span className="text-[11px] text-muted-foreground">
                        {PAYMENT_LABELS[r.paymentMethod] ?? r.paymentMethod}
                      </span>
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={!!bill && !state.blocked}
        onOpenChange={(open) => {
          if (!open) select("");
        }}
      >
        <DialogContent className="max-w-md p-4 sm:p-5">
          {bill && (
            <div className="space-y-3">
              <DialogHeader className="no-print pr-6 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="text-base">
                    ใบเสร็จ {bill.code}
                  </DialogTitle>
                  {bill.status === "VOID" ? (
                    <Badge variant="destructive">ยกเลิกแล้ว</Badge>
                  ) : (
                    <Badge
                      variant="secondary"
                      className="bg-success/15 text-success hover:bg-success/15"
                    >
                      ชำระแล้ว
                    </Badge>
                  )}
                </div>
              </DialogHeader>

              <div className="no-print flex items-center justify-between gap-2 text-xs">
                <span className="text-muted-foreground">ขนาดกระดาษพิมพ์</span>
                <div
                  className="inline-flex rounded-lg border bg-muted/50 p-0.5"
                  role="group"
                  aria-label="ขนาดกระดาษใบเสร็จ"
                >
                  {(
                    [
                      { value: "58", label: "58 มม." },
                      { value: "80", label: "80 มม." },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => changePaper(opt.value)}
                      className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                        paper === opt.value
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-center rounded-xl bg-muted/60 p-3 sm:p-4 overflow-x-auto">
                <div
                  id="receipt"
                  data-paper={paper}
                  className={`w-full bg-white text-black shadow-sm border border-neutral-200 rounded-md ${
                    paper === "58"
                      ? "max-w-[58mm] px-3 py-3 text-[11px] leading-snug"
                      : "max-w-[80mm] px-4 py-4 text-[12px] leading-relaxed"
                  }`}
                >
                  <div className="text-center space-y-0.5 pb-2 border-b border-dashed border-neutral-400">
                    <div className="font-bold text-[14px] tracking-tight">
                      BranchFlow
                    </div>
                    <div className="font-medium text-neutral-800">
                      {bill.outlet}
                    </div>
                    <div className="text-[11px] text-neutral-600">
                      ใบเสร็จรับเงินอย่างย่อ
                    </div>
                  </div>

                  {bill.status === "VOID" && (
                    <div className="my-2 border border-dashed border-black py-1 text-center font-bold text-[11px]">
                      *** ยกเลิกบิลแล้ว ***
                    </div>
                  )}

                  <div className="py-2 space-y-0.5 text-[11px] text-neutral-700 border-b border-dashed border-neutral-400">
                    <div className="flex justify-between gap-2">
                      <span>เลขที่</span>
                      <span className="font-medium text-black num">
                        {bill.code}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>วันที่</span>
                      <span className="num">
                        {new Date(bill.createdAt).toLocaleString("th-TH", {
                          timeZone: "Asia/Bangkok",
                          dateStyle: "short",
                          timeStyle: "medium",
                        })}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>พนักงาน</span>
                      <span className="truncate">{bill.cashier}</span>
                    </div>
                  </div>

                  <div className="py-2 space-y-1.5 border-b border-dashed border-neutral-400">
                    <div className="flex justify-between text-[11px] text-neutral-600">
                      <span>รายการ</span>
                      <span>รวม</span>
                    </div>
                    {bill.itemDetail.map((line: any, i: number) => {
                      const qty = Number(line.qty || 0);
                      const unitPrice = Number(line.unitPrice || 0);
                      return (
                        <div
                          key={i}
                          className="flex items-start justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <div className="break-words">{line.name}</div>
                            <div className="text-[10px] text-neutral-600 num">
                              {fmt(qty)} × {bath(unitPrice)}
                            </div>
                          </div>
                          <span className="num shrink-0 font-medium">
                            {bath(qty * unitPrice)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="py-2 space-y-1 border-b border-dashed border-neutral-400">
                    <div className="flex justify-between text-neutral-700">
                      <span>จำนวนรวม</span>
                      <span className="num">{fmt(totalQty)} ชิ้น</span>
                    </div>
                    <div className="flex justify-between text-neutral-700">
                      <span>รวมก่อนส่วนลด</span>
                      <span className="num">{bath(subtotal)}</span>
                    </div>
                    {bill.discount > 0 && (
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-neutral-800">
                          <span>ส่วนลด</span>
                          <span className="num">−{bath(bill.discount)}</span>
                        </div>
                        {bill.promoApplied && (
                          <div className="text-[10px] text-neutral-600 leading-tight">
                            โปรโมชั่น: {bill.promoApplied}
                          </div>
                        )}
                      </div>
                    )}
                    <div className="flex justify-between font-bold text-[14px] pt-1 border-t border-neutral-300">
                      <span>
                        {bill.status === "VOID" ? "ยอดเดิม (ยกเลิก)" : "ยอดสุทธิ"}
                      </span>
                      <span className="num">{bath(bill.total)}</span>
                    </div>
                  </div>

                  <div className="py-2 space-y-0.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-neutral-700">ช่องทางชำระ</span>
                      <span className="font-medium">{paymentLabel}</span>
                    </div>
                    {paymentInfo && bill.paymentMethod === "CASH" && (
                      <>
                        <div className="flex justify-between">
                          <span className="text-neutral-700">รับเงิน</span>
                          <span className="num">
                            {bath(paymentInfo.received)}
                          </span>
                        </div>
                        <div className="flex justify-between font-semibold">
                          <span>เงินทอน</span>
                          <span className="num">
                            {bath(paymentInfo.change)}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="pt-2 border-t border-dashed border-neutral-400 text-center space-y-0.5 text-[11px] text-neutral-600">
                    <div>ขอบคุณที่ใช้บริการ</div>
                    <div className="text-[10px]">
                      โปรดตรวจสอบสินค้าและเงินทอนก่อนออกจากร้าน
                    </div>
                  </div>
                </div>
              </div>

              <div className="no-print flex flex-wrap items-center gap-2">
                <Button className="flex-1" onClick={() => window.print()}>
                  <Printer className="h-4 w-4 mr-1.5" />
                  พิมพ์ใบเสร็จ ({paper} มม.)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleCopyCode}
                  title="คัดลอกเลขบิล"
                >
                  {copied ? (
                    <Check className="h-4 w-4 mr-1.5 text-success" />
                  ) : (
                    <Copy className="h-4 w-4 mr-1.5" />
                  )}
                  คัดลอกเลขบิล
                </Button>
              </div>

              {bill.canVoid && (
                <div className="no-print border-t pt-2.5">
                  <button
                    type="button"
                    onClick={() => setShowVoid((prev) => !prev)}
                    className="flex w-full items-center justify-between text-xs font-medium text-destructive hover:underline py-1"
                  >
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      ยกเลิกบิลและคืนสต๊อก
                    </span>
                    {showVoid ? (
                      <ChevronUp className="h-4 w-4" />
                    ) : (
                      <ChevronDown className="h-4 w-4" />
                    )}
                  </button>
                  {showVoid && (
                    <div className="mt-2 space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                      <Input
                        placeholder="ระบุเหตุผลยกเลิกบิล (จำเป็น)"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                      />
                      <Button
                        variant="destructive"
                        className="w-full"
                        disabled={!reason.trim() || cancel.isPending}
                        onClick={async () => {
                          if (
                            await confirm({
                              title: "ยกเลิกบิล " + bill.code + "?",
                              description: reason + " · คืนสินค้าเข้าล็อตเดิม",
                              confirmText: "ยืนยันยกเลิกบิล",
                              destructive: true,
                            })
                          )
                            cancel.mutate();
                        }}
                      >
                        {cancel.isPending ? "กำลังยกเลิกบิล…" : "ยกเลิกบิลและคืนสต๊อก"}
                      </Button>
                    </div>
                  )}
                </div>
              )}

              <Button
                type="button"
                variant="outline"
                className="no-print w-full"
                onClick={() => select("")}
              >
                ปิด
              </Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
