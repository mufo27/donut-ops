"use client";
import { CashPanel } from "@/components/CashPanel";
import { useMemo, useState, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Tag,
  ScanBarcode,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { bath, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm";

export default function PosPage() {
  const outlet = useOutlet();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [q, setQ] = useState("");
  const [barcode, setBarcode] = useState("");
  const [cart, setCart] = useState<
    Record<string, { product: any; qty: number }>
  >({});
  const [method, setMethod] = useState("CASH");

  const { data: products } = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
  });
  const { data: stock } = useQuery({
    queryKey: ["stock", outlet, "PRODUCT"],
    queryFn: () => api(`/stock${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: preview } = useQuery({
    queryKey: [
      "promo-preview",
      Object.values(cart)
        .map((c) => `${c.product.id}:${c.qty}`)
        .join(","),
    ],
    queryFn: () =>
      api("/promotions/preview", {
        method: "POST",
        body: JSON.stringify({
          items: Object.values(cart).map((c) => ({
            productId: c.product.id,
            qty: c.qty,
          })),
        }),
      }),
    enabled: Object.keys(cart).length > 0,
  });

  const stockOf = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of stock ?? []) m[s.productId] = s.available;
    return m;
  }, [stock]);
  const list = (products ?? []).filter(
    (p: any) => p.active !== false && p.name.includes(q),
  );
  const items = Object.values(cart);
  const subtotal =
    preview?.subtotal ??
    items.reduce((s, c) => s + Number(c.product.retailPrice) * c.qty, 0);
  const discount = preview?.discount ?? 0;
  const total = preview?.total ?? subtotal - discount;

  const request = useRef({ key: "", id: "" });
  const { data: shift } = useQuery({
    queryKey: ["shifts", outlet],
    queryFn: () => api("/shifts?outletId=" + encodeURIComponent(outlet!)),
    enabled: !!outlet,
  });
  const checkout = useMutation({
    mutationFn: () => {
      const key = JSON.stringify([outlet, shift?.active?.id, items, method]);
      if (request.current.key !== key)
        request.current = { key, id: crypto.randomUUID() };
      return api("/sales", {
        method: "POST",
        body: JSON.stringify({
          outletId: outlet,
          orderType: "RETAIL",
          requestId: request.current.id,
          shiftId: shift?.active?.id,
          items: items.map((c) => ({ productId: c.product.id, qty: c.qty })),
          paymentMethod: method,
        }),
      });
    },
    onSuccess: (r: any) => {
      request.current.key = "";
      qc.invalidateQueries({ queryKey: ["shifts"] });
      toast.success(`ขายสำเร็จ ${r.code} · ${bath(r.total)}`);
      setCart({});
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["summary"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const scanBarcode = async () => {
    const code = barcode.trim();
    if (!code) return;
    try {
      const p = await api(
        `/products/lookup?barcode=${encodeURIComponent(code)}`,
      );
      add(p);
      setBarcode("");
    } catch (e: any) {
      toast.error(e.message || "ไม่พบสินค้าจาก barcode นี้");
    }
  };

  const add = (p: any) => {
    if (!outlet) return toast.error("เลือกสาขาก่อน (มุมซ้ายบน)");
    setCart((c) => ({
      ...c,
      [p.id]: { product: p, qty: (c[p.id]?.qty ?? 0) + 1 },
    }));
  };
  const setQty = (id: string, qty: number) =>
    setCart((c) => {
      const n = { ...c };
      if (qty <= 0) delete n[id];
      else n[id] = { ...n[id], qty };
      return n;
    });

  return (
    <div className="grid lg:grid-cols-12 gap-4">
      {outlet && <CashPanel key={outlet} outletId={outlet} data={shift} />}
      <Card className="lg:col-span-8">
        <div className="flex items-center justify-between border-b px-5 py-3.5 gap-3 flex-wrap">
          <div className="font-semibold text-sm">ขาย / POS</div>
          <div className="relative w-48">
            <ScanBarcode className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="scan barcode + Enter"
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && scanBarcode()}
            />
          </div>
          <div className="relative w-56">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="ค้นหาเมนู"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
            {list.map((p: any) => {
              const avail = stockOf[p.id];
              return (
                <button
                  key={p.id}
                  onClick={() => add(p)}
                  className="group text-left rounded-xl border bg-card p-3.5 hover:border-foreground/30 hover:shadow-sm transition-all"
                >
                  <div className="text-sm font-medium leading-tight">
                    {p.name}
                  </div>
                  <div className="mt-1 text-sm font-semibold num">
                    {bath(Number(p.retailPrice))}
                  </div>
                  <div
                    className={`mt-1 text-xs ${avail === undefined ? "text-muted-foreground" : avail <= 0 ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {avail === undefined ? "—" : `พร้อมขาย ${fmt(avail)}`}
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <Card className="lg:col-span-4 self-start">
        <div className="flex items-center gap-2 border-b px-5 py-3.5">
          <ShoppingCart className="h-4 w-4" />
          <span className="font-semibold text-sm">ตะกร้า</span>
          {items.length > 0 && (
            <Badge variant="secondary" className="ml-auto">
              {items.length}
            </Badge>
          )}
        </div>
        <CardContent className="p-4 space-y-3">
          {items.length === 0 && (
            <p className="text-sm text-muted-foreground py-8 text-center">
              ยังไม่มีสินค้า
            </p>
          )}
          {items.map((c) => (
            <div key={c.product.id} className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">
                  {c.product.name}
                </div>
                <div className="text-xs text-muted-foreground num">
                  {bath(Number(c.product.retailPrice))}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setQty(c.product.id, c.qty - 1)}
                >
                  <Minus className="h-3.5 w-3.5" />
                </Button>
                <span className="w-6 text-center text-sm num">{c.qty}</span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => setQty(c.product.id, c.qty + 1)}
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground"
                onClick={() => setQty(c.product.id, 0)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
          {discount > 0 && (
            <div className="flex items-center gap-2 rounded-lg bg-success/10 text-success px-3 py-2 text-xs font-medium">
              <Tag className="h-3.5 w-3.5" />{" "}
              {preview?.promoApplied?.join(" · ") ?? "โปรโมชั่น"} −
              {bath(discount)}
            </div>
          )}
          <div className="border-t pt-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>รวมก่อนส่วนลด</span>
              <span className="num">{bath(subtotal)}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>ยอดสุทธิ</span>
              <span className="num text-base">{bath(total)}</span>
            </div>
          </div>
          <Select value={method} onValueChange={setMethod}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="CASH">เงินสด</SelectItem>
              <SelectItem value="TRANSFER">โอน</SelectItem>
              <SelectItem value="CARD">บัตรเครดิต</SelectItem>
            </SelectContent>
          </Select>
          <Button
            className="w-full"
            disabled={
              items.length === 0 || checkout.isPending || !shift?.active
            }
            onClick={async () => {
              const ok = await confirm({
                title: "ยืนยันรับเงินและบันทึกการขาย?",
                description: `ยอดสุทธิ ${bath(total)} · ระบบจะตัดสต๊อกแบบ FEFO`,
                confirmText: "รับเงิน",
              });
              if (ok) checkout.mutate();
            }}
          >
            {!shift?.active
              ? "เปิดกะก่อนรับเงิน"
              : checkout.isPending
                ? "กำลังบันทึก…"
                : "รับเงิน"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
