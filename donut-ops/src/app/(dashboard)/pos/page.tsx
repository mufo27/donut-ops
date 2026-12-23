"use client";
import { ReceiptHistory } from "@/components/ReceiptHistory";
import { useQueryStatus } from "@/components/QueryStatus";
import { getOutlet } from "@/lib/outletStore";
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
  type Cart = Record<string, { product: any; qty: number }>;
  const [carts, setCarts] = useState<Record<string, Cart>>({});
  const cart = outlet ? (carts[outlet] ?? {}) : {};
  const setCart = (change: (cart: Cart) => Cart) => {
    if (outlet)
      setCarts((prev) => ({ ...prev, [outlet]: change(prev[outlet] ?? {}) }));
  };
  const [held, hold] = useState<Record<string, Cart>>({});
  const [receipt, selectReceipt] = useState("");
  const [category, filterCategory] = useState("");
  const [cash, setCash] = useState<Record<string, string>>({});
  const tender = outlet ? (cash[outlet] ?? "") : "";
  const [method, setMethod] = useState("CASH");

  const productsQuery = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
  });
  const products = productsQuery.data;
  const stockQuery = useQuery({
    queryKey: ["stock", outlet, "PRODUCT"],
    enabled: !!outlet,
    queryFn: () => api(`/stock${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const stock = stockQuery.data;
  const previewQuery = useQuery({
    queryKey: [
      "promo-preview",
      outlet,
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
    (p: any) =>
      p.active !== false &&
      (!category || p.categoryId === category) &&
      p.name.includes(q),
  );
  const items = Object.values(cart);
  const preview = previewQuery.data;
  const ready =
    previewQuery.isSuccess &&
    !previewQuery.isFetching &&
    Number.isFinite(preview?.total);
  const { subtotal, discount, total } = ready ? preview : {};
  const requests = useRef(new Map<string, string>());
  const shiftQuery = useQuery({
    queryKey: ["shifts", outlet],
    queryFn: () => api("/shifts?outletId=" + encodeURIComponent(outlet!)),
    enabled: !!outlet,
  });
  const shift = shiftQuery.data;
  const health = useQueryStatus([
    productsQuery,
    ...(outlet ? [stockQuery, shiftQuery] : []),
  ]);
  const promotion = useQueryStatus(items.length ? [previewQuery] : []);
  const shortage = items.some((c) => c.qty > (stockOf[c.product.id] ?? 0));
  const payable =
    !!outlet &&
    !!shift?.active &&
    ready &&
    !shortage &&
    (method !== "CASH" || !tender || Number(tender) >= total) &&
    !health.blocked &&
    !health.refreshing &&
    !promotion.blocked;
  const key = JSON.stringify([
    outlet,
    shift?.active?.id,
    items.map((c) => [c.product.id, c.qty]),
    method,
    total,
  ]);
  const checkout = useMutation({
    mutationFn: (confirmed: string) => {
      if (!payable || !outlet || getOutlet() !== outlet || confirmed !== key)
        throw new Error("ข้อมูลเปลี่ยนแล้ว กรุณายืนยันอีกครั้ง");
      if (!requests.current.has(key))
        requests.current.set(key, crypto.randomUUID());
      return api("/sales", {
        method: "POST",
        body: JSON.stringify({
          outletId: outlet,
          orderType: "RETAIL",
          requestId: requests.current.get(key),
          expectedTotal: total,
          shiftId: shift?.active?.id,
          items: items.map((c) => ({ productId: c.product.id, qty: c.qty })),
          paymentMethod: method,
        }),
      });
    },
    onSuccess: (r: any) => {
      requests.current.delete(key);
      qc.invalidateQueries({ queryKey: ["receipts"] });
      selectReceipt(r.code);
      if (outlet) setCash((old) => ({ ...old, [outlet]: "" }));
      qc.invalidateQueries({ queryKey: ["shifts"] });
      toast.success(`ขายสำเร็จ ${r.code} · ${bath(r.total)}`);
      setCart(() => ({}));
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["summary"] });
    },
    onError: (e: Error) => {
      toast.error(e.message);
      for (const name of ["promo-preview", "products", "stock", "shifts"])
        void qc.invalidateQueries({ queryKey: [name] });
    },
  });

  const scanBarcode = async () => {
    const code = barcode.trim();
    if (!code) return;
    setBarcode("");
    try {
      const p = await api(
        `/products/lookup?barcode=${encodeURIComponent(code)}`,
      );
      if (getOutlet() !== outlet) return;
      add(p);
    } catch (e: any) {
      toast.error(e.message || "ไม่พบสินค้าจาก barcode นี้");
    }
  };

  const add = (p: any) => {
    if (!outlet) return toast.error("เลือกสาขาก่อน (มุมซ้ายบน)");
    if (
      checkout.isPending ||
      health.blocked ||
      health.refreshing ||
      p.active === false ||
      !(stockOf[p.id] > (cart[p.id]?.qty ?? 0))
    )
      return toast.error("สินค้าไม่พร้อมขายหรือจำนวนไม่พอ");
    setCart((c) =>
      (c[p.id]?.qty ?? 0) >= stockOf[p.id]
        ? c
        : {
            ...c,
            [p.id]: { product: p, qty: (c[p.id]?.qty ?? 0) + 1 },
          },
    );
  };
  const setQty = (id: string, qty: number) =>
    setCart((c) => {
      if (
        checkout.isPending ||
        !c[id] ||
        (qty > c[id].qty && qty > (stockOf[id] ?? 0))
      )
        return c;
      const n = { ...c };
      if (qty <= 0) delete n[id];
      else n[id] = { ...n[id], qty };
      return n;
    });

  if (!outlet) return <p className="p-4">เลือกสาขาก่อนเริ่มขาย</p>;
  if (health.blocked) return health.notice;
  return (
    <div className="grid lg:grid-cols-12 gap-4">
      {health.notice && <div className="col-span-full">{health.notice}</div>}
      {outlet && <CashPanel key={outlet} outletId={outlet} data={shift} />}
      <ReceiptHistory
        key={"receipts-" + outlet}
        outletId={outlet}
        code={receipt}
        select={selectReceipt}
      />
      <Card className="lg:col-span-8">
        <div className="flex items-center justify-between border-b px-5 py-3.5 gap-3 flex-wrap">
          <select
            aria-label="หมวดสินค้า"
            className="border rounded-lg bg-card p-2 text-sm"
            value={category}
            onChange={(e) => filterCategory(e.target.value)}
          >
            <option value="">ทุกหมวดสินค้า</option>
            {Array.from(
              new Map<string, string>(
                (products ?? []).map((p: any) => [
                  p.categoryId,
                  p.category?.name,
                ]),
              ).entries(),
            ).map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
          <div className="relative w-48">
            <ScanBarcode className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              disabled={checkout.isPending || health.refreshing}
              placeholder="สแกนบาร์โค้ด + Enter"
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
          {!list.length && <p className="text-sm">ไม่พบสินค้า</p>}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
            {list.map((p: any) => {
              const avail = stockOf[p.id];
              return (
                <button
                  key={p.id}
                  disabled={
                    checkout.isPending ||
                    health.refreshing ||
                    !(avail > (cart[p.id]?.qty ?? 0))
                  }
                  onClick={() => add(p)}
                  className="group text-left rounded-xl border bg-card p-3.5 hover:border-foreground/30 hover:shadow-sm transition-all"
                >
                  {p.image && (
                    <img
                      className="rounded-lg object-cover w-full h-24 mb-2"
                      alt=""
                      src={p.image}
                    />
                  )}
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

      <button
        className="lg:hidden sticky bottom-0 z-10 bg-primary text-primary-foreground rounded-lg p-3"
        onClick={() => document.getElementById("cart")?.scrollIntoView()}
      >
        ตะกร้า {items.length} รายการ · {ready ? bath(total) : "—"}
      </button>
      <Card
        id="cart"
        className="lg:col-span-4 self-start lg:sticky lg:top-3 lg:max-h-[80vh] lg:overflow-auto"
      >
        <div className="flex items-center gap-2 border-b px-5 py-3.5">
          <ShoppingCart className="h-4 w-4" />
          <span className="font-semibold text-sm">ตะกร้า</span>
          <Button
            variant="outline"
            size="sm"
            disabled={checkout.isPending || (!items.length && !held[outlet])}
            onClick={() => {
              const old = held[outlet];
              hold((prev) => {
                const next = { ...prev };
                if (items.length) next[outlet] = cart;
                else delete next[outlet];
                return next;
              });
              setCart(() => old ?? {});
              setCash((prev) => ({ ...prev, [outlet]: "" }));
              qc.invalidateQueries({ queryKey: ["promo-preview"] });
            }}
          >
            {held[outlet] ? (items.length ? "สลับบิล" : "เรียกบิลคืน") : "พักบิล"}
          </Button>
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
                  disabled={
                    checkout.isPending ||
                    health.refreshing ||
                    !(stockOf[c.product.id] > c.qty)
                  }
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
          {promotion.notice}
          {shortage && (
            <p role="alert" className="text-destructive text-sm">
              จำนวนเกินยอดพร้อมขาย กรุณาลดจำนวนสินค้า
            </p>
          )}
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
              <span className="num">{ready ? bath(subtotal) : "—"}</span>
            </div>
            <div className="flex justify-between font-semibold">
              <span>ยอดสุทธิ</span>
              <span className="num text-base">{ready ? bath(total) : "—"}</span>
            </div>
          </div>
          {method === "CASH" && (
            <>
              <Input
                type="number"
                min="0"
                step="0.01"
                value={tender}
                onChange={(e) =>
                  setCash((prev) => ({ ...prev, [outlet]: e.target.value }))
                }
                placeholder="เงินรับ (เว้นว่างเมื่อรับพอดี)"
              />
              {ready && tender && (
                <p>
                  {Number(tender) < total
                    ? "เงินรับไม่พอ"
                    : "เงินทอน " + bath(Number(tender) - total)}
                </p>
              )}
            </>
          )}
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
            disabled={!payable || checkout.isPending}
            onClick={async () => {
              const ok = await confirm({
                title: "ยืนยันรับเงินและบันทึกการขาย?",
                description: `ยอดสุทธิ ${bath(total)} · ระบบจะตัดสต๊อกแบบ FEFO`,
                confirmText: "รับเงิน",
              });
              if (ok) checkout.mutate(key);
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
