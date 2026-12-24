"use client";
import Image from "next/image";
import {
  ReceiptHistory,
  type LastPaymentInfo,
} from "@/components/ReceiptHistory";
import { useQueryStatus } from "@/components/QueryStatus";
import { getOutlet } from "@/lib/outletStore";
import { CashPanel } from "@/components/CashPanel";
import { useMemo, useState, useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Tag,
  ScanBarcode,
  Banknote,
  QrCode,
  CreditCard,
  PauseCircle,
  PlayCircle,
  RotateCcw,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { bath, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm";

const PAYMENT_METHODS = [
  { id: "CASH", label: "เงินสด", icon: Banknote },
  { id: "TRANSFER", label: "โอน", icon: QrCode },
  { id: "CARD", label: "บัตรเครดิต", icon: CreditCard },
] as const;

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
  const [lastPayment, setLastPayment] = useState<LastPaymentInfo | null>(null);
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
  const categories = useMemo(
    () =>
      Array.from(
        new Map<string, string>(
          (products ?? [])
            .filter((p: any) => p.active !== false && p.categoryId)
            .map((p: any) => [p.categoryId, p.category?.name]),
        ).entries(),
      ),
    [products],
  );
  const list = (products ?? []).filter(
    (p: any) =>
      p.active !== false &&
      (!category || p.categoryId === category) &&
      p.name.includes(q),
  );
  const items = Object.values(cart);
  const itemCount = items.reduce((sum, c) => sum + c.qty, 0);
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
      if (method === "CASH" && tender && Number(tender) >= Number(r.total)) {
        setLastPayment({
          code: r.code,
          received: Number(tender),
          change: Number(tender) - Number(r.total),
        });
      } else {
        setLastPayment(null);
      }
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

  const quickCashAmounts = useMemo(() => {
    if (!ready || !total || total <= 0) return [];
    const candidates = [50, 100, 200, 500, 1000].filter((n) => n > total);
    return candidates.slice(0, 3);
  }, [ready, total]);

  if (!outlet) return <p className="p-4">เลือกสาขาก่อนเริ่มขาย</p>;
  if (health.blocked) return health.notice;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(340px,33%)] gap-4">
      {health.notice && <div className="col-span-full">{health.notice}</div>}

      <CashPanel
        key={outlet}
        outletId={outlet}
        data={shift}
        extraActions={
          <ReceiptHistory
            key={"receipts-" + outlet}
            outletId={outlet}
            code={receipt}
            select={selectReceipt}
            lastPayment={lastPayment}
          />
        }
      />

      <Card>
        <div className="border-b px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="ค้นหาเมนู"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="relative w-full sm:w-56">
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
          </div>

          {categories.length > 0 && (
            <div
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
              role="group"
              aria-label="หมวดสินค้า"
            >
              <button
                type="button"
                onClick={() => filterCategory("")}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                  !category
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background hover:bg-muted text-foreground"
                }`}
              >
                ทั้งหมด
              </button>
              {categories.map(([id, name]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => filterCategory(id)}
                  className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
                    category === id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-background hover:bg-muted text-foreground"
                  }`}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>

        <CardContent className="p-4">
          {!list.length && (
            <p className="text-sm text-muted-foreground text-center py-8">
              ไม่พบสินค้า
            </p>
          )}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,114px),1fr))] sm:grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2 sm:gap-3">
            {list.map((p: any) => {
              const avail = stockOf[p.id];
              const inCart = cart[p.id]?.qty ?? 0;
              const unavailable = !(avail > inCart);
              const outOfStock = avail === undefined || avail <= 0;
              return (
                <button
                  key={p.id}
                  disabled={
                    checkout.isPending || health.refreshing || unavailable
                  }
                  onClick={() => add(p)}
                  className={`relative group text-left rounded-xl border p-2 sm:p-3.5 transition-all ${
                    inCart > 0
                      ? "border-primary bg-primary/5 ring-1 ring-primary/30 shadow-sm"
                      : outOfStock
                        ? "bg-muted/40 opacity-60 cursor-not-allowed"
                        : "bg-card hover:border-primary/50 hover:shadow-sm"
                  }`}
                >
                  {inCart > 0 && (
                    <span className="absolute -top-2 -right-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground shadow-sm num">
                      ×{inCart}
                    </span>
                  )}
                  {p.image && (
                    <Image
                      unoptimized
                      width={160}
                      height={96}
                      className="rounded-lg object-cover w-full h-24 mb-2"
                      alt=""
                      src={p.image}
                    />
                  )}
                  <div className="text-sm font-medium leading-snug">
                    {p.name}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold num">
                      {bath(Number(p.retailPrice))}
                    </span>
                    <span
                      className={`text-[11px] font-medium px-1.5 py-0.5 rounded-md num ${
                        outOfStock
                          ? "bg-destructive/10 text-destructive"
                          : avail <= 5
                            ? "bg-warning/15 text-warning"
                            : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {avail === undefined
                        ? "—"
                        : avail <= 0
                          ? "หมด"
                          : `พร้อมขาย ${fmt(avail)}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      <button
        className="lg:hidden sticky bottom-2 z-10 flex items-center justify-between bg-primary text-primary-foreground rounded-xl px-4 py-3 shadow-lg font-medium"
        onClick={() => document.getElementById("cart")?.scrollIntoView()}
      >
        <span className="flex items-center gap-2">
          <ShoppingCart className="h-4 w-4" />
          ตะกร้า ({itemCount})
        </span>
        <span className="num font-semibold">{ready ? bath(total) : "—"}</span>
      </button>

      <Card
        id="cart"
        className="self-start lg:sticky lg:top-3 lg:max-h-[calc(100dvh-6rem)] lg:overflow-auto"
      >
        <div className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
          <ShoppingCart className="h-4 w-4 text-primary" />
          <span className="font-semibold text-sm">ตะกร้า</span>
          {itemCount > 0 && (
            <Badge variant="secondary" className="num">
              {itemCount}
            </Badge>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            {items.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 px-2 text-muted-foreground hover:text-destructive"
                disabled={checkout.isPending}
                onClick={async () => {
                  const ok = await confirm({
                    title: "ล้างตะกร้า?",
                    description: `ต้องการลบสินค้าทั้งหมด ${itemCount} ชิ้นออกจากตะกร้าหรือไม่`,
                    confirmText: "ล้างตะกร้า",
                    destructive: true,
                  });
                  if (ok) {
                    setCart(() => ({}));
                    setCash((prev) => ({ ...prev, [outlet]: "" }));
                  }
                }}
              >
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                ล้าง
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="h-8 px-2.5"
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
              {held[outlet] ? (
                items.length ? (
                  <>
                    <PauseCircle className="h-3.5 w-3.5 mr-1" />
                    สลับบิล
                  </>
                ) : (
                  <>
                    <PlayCircle className="h-3.5 w-3.5 mr-1" />
                    เรียกบิลคืน
                  </>
                )
              ) : (
                <>
                  <PauseCircle className="h-3.5 w-3.5 mr-1" />
                  พักบิล
                </>
              )}
            </Button>
          </div>
        </div>

        <CardContent className="p-4 space-y-3">
          {items.length === 0 && (
            <div className="py-10 text-center space-y-1.5">
              <ShoppingCart className="h-8 w-8 mx-auto text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">ยังไม่มีสินค้า</p>
              <p className="text-xs text-muted-foreground/80">
                กดเลือกเมนูทางซ้าย หรือสแกนบาร์โค้ดเพื่อเริ่มขาย
              </p>
            </div>
          )}

          <div className="space-y-2">
            {items.map((c) => (
              <div
                key={c.product.id}
                className="grid grid-cols-[1fr_auto_auto] items-center gap-2 rounded-lg border bg-background/60 p-2"
              >
                <div className="col-span-full min-w-0">
                  <div className="text-sm font-medium break-words">
                    {c.product.name}
                  </div>
                  <div className="text-xs text-muted-foreground num">
                    {bath(Number(c.product.retailPrice))} / ชิ้น
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9"
                    onClick={() => setQty(c.product.id, c.qty - 1)}
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </Button>
                  <span className="w-6 text-center text-sm font-medium num">
                    {c.qty}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9"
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
                <div className="text-right text-sm font-semibold num">
                  {bath(Number(c.product.retailPrice) * c.qty)}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 text-muted-foreground hover:text-destructive shrink-0"
                  onClick={() => setQty(c.product.id, 0)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>

          {promotion.notice}
          {shortage && (
            <p role="alert" className="text-destructive text-sm">
              จำนวนเกินยอดพร้อมขาย กรุณาลดจำนวนสินค้า
            </p>
          )}
          {discount > 0 && (
            <div className="flex items-center gap-2 rounded-lg bg-success/10 text-success px-3 py-2 text-xs font-medium">
              <Tag className="h-3.5 w-3.5 shrink-0" />{" "}
              <span className="truncate">
                {preview?.promoApplied?.join(" · ") ?? "โปรโมชั่น"}
              </span>
              <span className="ml-auto num shrink-0">−{bath(discount)}</span>
            </div>
          )}

          <div className="rounded-xl bg-muted/60 p-3 space-y-1.5 text-sm">
            <div className="flex justify-between text-muted-foreground">
              <span>รวมก่อนส่วนลด</span>
              <span className="num">{ready ? bath(subtotal) : "—"}</span>
            </div>
            <div className="flex justify-between items-baseline font-semibold pt-1 border-t">
              <span>ยอดสุทธิ</span>
              <span className="num text-xl text-primary">
                {ready ? bath(total) : "—"}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-xs font-medium text-muted-foreground">
              วิธีชำระเงิน
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {PAYMENT_METHODS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMethod(id)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-2 px-1 text-xs font-medium transition-colors ${
                    method === id
                      ? "border-primary bg-primary/10 text-primary"
                      : "bg-card hover:bg-muted text-muted-foreground"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>

          {method === "CASH" && (
            <div className="space-y-2">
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
              {ready && total > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                    onClick={() =>
                      setCash((prev) => ({ ...prev, [outlet]: String(total) }))
                    }
                  >
                    พอดี
                  </Button>
                  {quickCashAmounts.map((amt) => (
                    <Button
                      key={amt}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2.5 text-xs num"
                      onClick={() =>
                        setCash((prev) => ({ ...prev, [outlet]: String(amt) }))
                      }
                    >
                      {bath(amt)}
                    </Button>
                  ))}
                </div>
              )}
              {ready && tender && (
                <div
                  className={`rounded-lg px-3 py-2 text-sm font-semibold flex justify-between items-center ${
                    Number(tender) < total
                      ? "bg-destructive/10 text-destructive"
                      : "bg-success/10 text-success"
                  }`}
                >
                  {Number(tender) < total ? (
                    <span>เงินรับไม่พอ</span>
                  ) : (
                    <span>เงินทอน {bath(Number(tender) - total)}</span>
                  )}
                </div>
              )}
            </div>
          )}

          <Button
            className="w-full h-11 text-base font-semibold"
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
