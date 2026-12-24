"use client";
import { PageHeader } from "@/components/PageHeader";
import { CashPanel } from "@/components/CashPanel";
import { useMemo, useRef, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Plus,
  Minus,
  Trash2,
  CircleDot,
  CalendarClock,
  CreditCard,
  Banknote,
  QrCode,
  User,
  Store,
  Search,
  ScanBarcode,
  ShoppingCart,
  ClipboardList,
  RotateCcw,
  PauseCircle,
  PlayCircle,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet, useViewScope } from "@/hooks/useOutlet";
import { getOutlet, scopeParams } from "@/lib/outletStore";
import { hasPerm } from "@/lib/rbac";
import { unitPrice } from "@/lib/pricing";
import { bath, dt, fmt } from "@/lib/utils";
import { toast } from "sonner";
import { useConfirm } from "@/components/confirm";
import { usePagination, Pager } from "@/components/Pager";
import { SearchInput, useSearch } from "@/components/Search";

const PAY_METHODS = [
  { id: "TRANSFER", label: "โอนเงิน", icon: QrCode },
  { id: "CASH", label: "เงินสด", icon: Banknote },
  { id: "CARD", label: "บัตร", icon: CreditCard },
] as const;

const PAY_LABEL: Record<string, string> = {
  CASH: "เงินสด",
  TRANSFER: "โอนเงิน",
  CARD: "บัตร",
};

const CUSTOMER_TYPE_LABEL: Record<string, string> = {
  WALKIN: "ทั่วไป",
  RESELLER: "ตัวแทน",
  EVENT: "อีเวนต์",
};

const SALE_ST: Record<string, { v: any; t: string }> = {
  PAID: { v: "success", t: "ชำระแล้ว" },
  VOID: { v: "destructive", t: "ยกเลิก" },
  VOIDED: { v: "destructive", t: "ยกเลิก" },
};

type CartItem = { product: any; qty: number };
type Cart = Record<string, CartItem>;
type HeldBill = { cart: Cart; customerId: string };

export default function WholesalePage() {
  const outlet = useOutlet();
  const viewScope = useViewScope();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite = hasPerm(perms, "wholesale.write");

  const [tab, setTab] = useState("order");
  const [customerByOutlet, setCustomerByOutlet] = useState<
    Record<string, string>
  >({});
  const customerId = outlet ? (customerByOutlet[outlet] ?? "") : "";
  const setCustomerId = (id: string) => {
    if (outlet) setCustomerByOutlet((prev) => ({ ...prev, [outlet]: id }));
  };

  const [paymentMethod, setPaymentMethod] =
    useState<(typeof PAY_METHODS)[number]["id"]>("TRANSFER");
  const [cash, setCash] = useState<Record<string, string>>({});
  const tender = outlet ? (cash[outlet] ?? "") : "";

  const [q, setQ] = useState("");
  const [barcode, setBarcode] = useState("");
  const [category, setCategory] = useState("");
  const [carts, setCarts] = useState<Record<string, Cart>>({});
  const [held, setHeld] = useState<Record<string, HeldBill>>({});
  const [detail, setDetail] = useState<any>(null);
  const requests = useRef(new Map<string, string>());

  const cart = outlet ? (carts[outlet] ?? {}) : {};
  const setCart = (change: (prev: Cart) => Cart) => {
    if (!outlet) return;
    setCarts((prev) => ({ ...prev, [outlet]: change(prev[outlet] ?? {}) }));
  };

  const { data: customers } = useQuery({
    queryKey: ["customers"],
    queryFn: () => api("/customers"),
    enabled: canWrite,
  });
  const { data: products } = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
    enabled: canWrite,
  });
  const { data: stock } = useQuery({
    queryKey: ["stock", outlet, "PRODUCT"],
    queryFn: () => api(`/stock${outlet ? `?outletId=${outlet}` : ""}`),
    enabled: canWrite && !!outlet,
  });
  const { data: shift } = useQuery({
    queryKey: ["shifts", outlet],
    queryFn: () => api("/shifts?outletId=" + encodeURIComponent(outlet!)),
    enabled: canWrite && !!outlet,
  });

  const wsParams = scopeParams(viewScope);
  wsParams.set("orderType", "WHOLESALE");
  const wsQs = wsParams.toString();
  const { data: orders } = useQuery({
    queryKey: ["sales-ws", wsQs],
    queryFn: () => api(`/sales?${wsQs}`),
  });

  const stockOf = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of stock ?? []) m[s.productId] = Number(s.available ?? 0);
    return m;
  }, [stock]);

  const categories = useMemo(
    () =>
      Array.from(
        new Map<string, string>(
          (products ?? [])
            .filter((p: any) => p.active !== false && p.categoryId)
            .map((p: any) => [p.categoryId, p.category?.name ?? "ไม่ระบุหมวด"]),
        ).entries(),
      ),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const kw = q.trim().toLowerCase();
    return (products ?? []).filter((p: any) => {
      if (p.active === false) return false;
      if (category && p.categoryId !== category) return false;
      if (!kw) return true;
      return (
        String(p.name ?? "")
          .toLowerCase()
          .includes(kw) ||
        String(p.sku ?? "")
          .toLowerCase()
          .includes(kw)
      );
    });
  }, [products, category, q]);

  const cartItems = Object.values(cart);
  const itemCount = cartItems.reduce((s, c) => s + c.qty, 0);
  const total = cartItems.reduce(
    (s, c) => s + unitPrice(c.product, "WHOLESALE") * c.qty,
    0,
  );
  const hasShortage = cartItems.some(
    (c) => !outlet || c.qty > (stockOf[c.product.id] ?? 0),
  );

  const quickCashAmounts = useMemo(() => {
    if (!total || total <= 0) return [];
    const base = [100, 500, 1000, 2000, 5000, 10000].filter((n) => n > total);
    return base.slice(0, 3);
  }, [total]);

  const selectedCustomer = useMemo(
    () => (customers ?? []).find((c: any) => c.id === customerId),
    [customers, customerId],
  );

  const cashValid =
    paymentMethod !== "CASH" || !tender || Number(tender) >= total;

  const canSubmit =
    !!outlet &&
    !!shift?.active &&
    !!customerId &&
    cartItems.length > 0 &&
    !hasShortage &&
    cashValid;

  const requestKey = JSON.stringify([
    outlet,
    shift?.active?.id,
    customerId,
    paymentMethod,
    cartItems.map((c) => [c.product.id, c.qty]),
    total,
  ]);

  const create = useMutation({
    mutationFn: (confirmed: string) => {
      if (
        !canSubmit ||
        !outlet ||
        getOutlet() !== outlet ||
        confirmed !== requestKey
      ) {
        throw new Error("ข้อมูลเปลี่ยนแล้ว กรุณายืนยันอีกครั้ง");
      }
      if (!requests.current.has(requestKey)) {
        requests.current.set(requestKey, crypto.randomUUID());
      }
      return api("/sales", {
        method: "POST",
        body: JSON.stringify({
          outletId: outlet,
          orderType: "WHOLESALE",
          shiftId: shift?.active?.id,
          expectedTotal: total,
          customerId,
          paymentMethod,
          requestId: requests.current.get(requestKey),
          items: cartItems.map((c) => ({
            productId: c.product.id,
            qty: c.qty,
          })),
        }),
      });
    },
    onSuccess: (r: any) => {
      requests.current.delete(requestKey);
      toast.success(`สร้างใบสั่งขายส่ง ${r.code} · ${bath(r.total)}`);
      setCart(() => ({}));
      if (outlet) setCash((prev) => ({ ...prev, [outlet]: "" }));
      qc.invalidateQueries({ queryKey: ["sales-ws"] });
      qc.invalidateQueries({ queryKey: ["shifts"] });
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["summary"] });
    },
    onError: (e: any) => {
      toast.error(e.message);
      void qc.invalidateQueries({ queryKey: ["shifts"] });
    },
  });

  const addToCart = (p: any) => {
    if (!outlet) return toast.error("เลือกสาขาก่อน (มุมซ้ายบน)");
    if (create.isPending || p.active === false) return;
    const avail = stockOf[p.id] ?? 0;
    const cur = cart[p.id]?.qty ?? 0;
    if (avail <= cur) {
      return toast.error(`สินค้าไม่พร้อมขายหรือจำนวนไม่พอ (คงเหลือ ${fmt(avail)})`);
    }
    setCart((prev) => ({
      ...prev,
      [p.id]: { product: p, qty: cur + 1 },
    }));
  };

  const scanBarcode = async () => {
    const code = barcode.trim();
    if (!code) return;
    setBarcode("");
    try {
      const p = await api(
        `/products/lookup?barcode=${encodeURIComponent(code)}`,
      );
      if (getOutlet() !== outlet) return;
      addToCart(p);
    } catch (e: any) {
      toast.error(e.message || "ไม่พบสินค้าจาก barcode นี้");
    }
  };

  const setItemQty = (id: string, qty: number) => {
    if (create.isPending || !Number.isFinite(qty)) return;
    setCart((prev) => {
      const entry = prev[id];
      if (!entry) return prev;
      const next = { ...prev };
      if (qty <= 0) {
        delete next[id];
        return next;
      }
      const avail = stockOf[id] ?? 0;
      next[id] = { ...entry, qty: avail > 0 ? Math.min(qty, avail) : qty };
      return next;
    });
  };

  const rows = (orders ?? []) as any[];
  const search = useSearch(rows);
  const pg = usePagination(search.rows, 10, search.q);

  const historyCard = (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
        <div className="font-semibold text-sm">
          ใบสั่งขายส่ง{" "}
          {canWrite ? "ล่าสุด" : "(อ่านอย่างเดียว — มุมลูกหนี้/รายได้)"}
        </div>
        {rows.length > 0 && (
          <SearchInput
            value={search.q}
            onChange={search.setQ}
            placeholder="ค้นหาเลขที่/ลูกค้า/สาขา…"
            className="w-60"
          />
        )}
      </div>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="whitespace-nowrap">เลขที่</TableHead>
              <TableHead className="min-w-[200px]">ลูกค้า</TableHead>
              <TableHead className="whitespace-nowrap">สาขา</TableHead>
              <TableHead className="whitespace-nowrap">ผู้ขาย</TableHead>
              <TableHead className="whitespace-nowrap">ชำระ</TableHead>
              <TableHead className="whitespace-nowrap">สถานะ</TableHead>
              <TableHead className="text-right whitespace-nowrap">
                มูลค่า
              </TableHead>
              <TableHead className="whitespace-nowrap">วันที่</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pg.slice.map((o: any) => (
              <TableRow
                key={o.id}
                tabIndex={0}
                className="cursor-pointer transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                onClick={() => setDetail(o)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetail(o);
                  }
                }}
              >
                <TableCell className="font-medium num whitespace-nowrap">
                  {o.code}
                </TableCell>
                <TableCell className="font-medium min-w-[200px]">
                  {o.customer ?? "—"}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                  {o.outlet}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs whitespace-nowrap">
                  {o.cashier ?? "—"}
                </TableCell>
                <TableCell className="text-xs whitespace-nowrap">
                  <Badge variant="outline">
                    {PAY_LABEL[o.paymentMethod] ?? o.paymentMethod}
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <Badge variant={SALE_ST[o.status]?.v ?? "muted"}>
                    {SALE_ST[o.status]?.t ?? o.status}
                  </Badge>
                </TableCell>
                <TableCell className="text-right num font-medium whitespace-nowrap">
                  {bath(o.total)}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs num whitespace-nowrap">
                  {dt(o.createdAt)}
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-10"
                >
                  <CircleDot className="mx-auto mb-2 h-6 w-6 opacity-40" />
                  ยังไม่มีใบสั่งขายส่ง
                </TableCell>
              </TableRow>
            )}
            {rows.length > 0 && search.rows.length === 0 && (
              <TableRow>
                <TableCell
                  colSpan={8}
                  className="text-center text-muted-foreground py-10"
                >
                  ไม่พบข้อมูลที่ตรงกับคำว่า “{search.q}”
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <Pager
        page={pg.page}
        pages={pg.pages}
        total={pg.total}
        onPage={pg.setPage}
        unit="ใบ"
      />
    </Card>
  );

  const detailDialog = (
    <Dialog open={!!detail} onOpenChange={(o) => !o && setDetail(null)}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        {detail && (
          <>
            <DialogHeader className="pr-8">
              <div className="flex items-center gap-2.5 flex-wrap">
                <DialogTitle className="num text-xl">{detail.code}</DialogTitle>
                <Badge variant={SALE_ST[detail.status]?.v ?? "muted"}>
                  {SALE_ST[detail.status]?.t ?? detail.status}
                </Badge>
              </div>
              <DialogDescription className="pt-0.5">
                ลูกค้า:{" "}
                <span className="font-medium text-foreground">
                  {detail.customer ?? "—"}
                </span>
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5">
                <Store className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">สาขา</p>
                  <p className="text-sm font-medium truncate">
                    {detail.outlet ?? "—"}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5">
                <User className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">ผู้ขาย</p>
                  <p className="text-sm font-medium truncate">
                    {detail.cashier ?? "—"}
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-2.5 rounded-lg border bg-muted/30 px-3 py-2.5">
                <CreditCard className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] text-muted-foreground">
                    วิธีชำระ / วันที่
                  </p>
                  <p className="text-sm font-medium">
                    {PAY_LABEL[detail.paymentMethod] ?? detail.paymentMethod}
                  </p>
                  <p className="text-xs text-muted-foreground num inline-flex items-center gap-1 mt-0.5">
                    <CalendarClock className="h-3 w-3 shrink-0" />
                    {dt(detail.createdAt)}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                รายการสินค้า
              </h4>
              <div className="rounded-lg border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead>สินค้า</TableHead>
                      <TableHead className="text-right w-24">จำนวน</TableHead>
                      <TableHead className="text-right w-28">
                        ราคา/ชิ้น
                      </TableHead>
                      <TableHead className="text-right w-28">รวม</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...(detail.itemDetail ?? [])]
                      .sort((a: any, b: any) =>
                        String(a.name ?? "").localeCompare(
                          String(b.name ?? ""),
                          "th",
                        ),
                      )
                      .map((i: any, x: number) => (
                        <TableRow key={x}>
                          <TableCell className="font-medium text-sm">
                            {i.name}
                          </TableCell>
                          <TableCell className="text-right num">
                            {fmt(i.qty)}
                          </TableCell>
                          <TableCell className="text-right num text-muted-foreground">
                            {bath(i.unitPrice)}
                          </TableCell>
                          <TableCell className="text-right num font-medium">
                            {bath(Number(i.qty) * Number(i.unitPrice))}
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
            </div>

            <div className="rounded-lg border bg-muted/20 px-4 py-3 space-y-1.5 text-sm">
              <div className="flex justify-between text-muted-foreground">
                <span>ยอดรวมสินค้า</span>
                <span className="num">
                  {bath(detail.subtotal ?? detail.total)}
                </span>
              </div>
              {detail.discount > 0 && (
                <div className="flex justify-between text-destructive">
                  <span>
                    ส่วนลด
                    {detail.promoApplied ? ` (${detail.promoApplied})` : ""}
                  </span>
                  <span className="num">-{bath(detail.discount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t pt-2 font-semibold text-base">
                <span>ยอดสุทธิ</span>
                <span className="num">{bath(detail.total)}</span>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={() => setDetail(null)}>
                ปิด
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );

  if (!canWrite) {
    return (
      <div className="space-y-5">
        <PageHeader />
        {historyCard}
        {detailDialog}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageHeader />
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList>
            <TabsTrigger value="order">
              <ShoppingCart className="h-4 w-4" />
              ขายส่ง
            </TabsTrigger>
            <TabsTrigger value="history">
              <ClipboardList className="h-4 w-4" />
              ประวัติ ({fmt(rows.length)})
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      <Tabs value={tab} onValueChange={setTab}>
        <TabsContent value="order" className="mt-0">
          {!outlet ? (
            <Card>
              <CardContent className="py-10 text-center text-sm text-muted-foreground">
                กรุณาเลือกสาขาที่มุมซ้ายบนก่อนเริ่มขายส่ง
              </CardContent>
            </Card>
          ) : (
            <div className="grid lg:grid-cols-12 gap-4">
              <CashPanel
                key={outlet}
                outletId={outlet}
                data={shift}
                extraActions={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setTab("history")}
                  >
                    <ClipboardList className="h-4 w-4 mr-1.5" />
                    ประวัติบิล
                  </Button>
                }
              />
              {/* ซ้าย: ค้นหา สแกนบาร์โค้ด หมวดหมู่ และกริดสินค้า (เหมือน /pos) */}
              <Card className="lg:col-span-8">
                <div className="border-b px-4 py-3 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        className="pl-9"
                        placeholder="ค้นหาเมนู หรือ SKU"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                      />
                    </div>
                    <div className="relative w-full sm:w-56">
                      <ScanBarcode className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        className="pl-9"
                        disabled={create.isPending}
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
                        onClick={() => setCategory("")}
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
                          onClick={() => setCategory(id)}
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
                  {!filteredProducts.length && (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      ไม่พบสินค้า
                    </p>
                  )}
                  <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
                    {filteredProducts.map((p: any) => {
                      const avail = stockOf[p.id];
                      const inCart = cart[p.id]?.qty ?? 0;
                      const unavailable = !(avail > inCart);
                      const outOfStock = avail === undefined || avail <= 0;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          disabled={create.isPending || unavailable}
                          onClick={() => addToCart(p)}
                          className={`relative group text-left rounded-xl border p-3.5 transition-all ${
                            inCart > 0
                              ? "border-primary bg-primary/5 ring-1 ring-primary/30 shadow-sm"
                              : outOfStock
                                ? "bg-muted/40 opacity-60 cursor-not-allowed"
                                : "bg-card hover:border-primary/50 hover:shadow-sm"
                          }`}
                        >
                          {inCart > 0 && (
                            <span className="absolute -top-2 -right-2 inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground shadow-sm num">
                              ×{fmt(inCart)}
                            </span>
                          )}
                          {p.image && (
                            <img
                              className="rounded-lg object-cover w-full h-24 mb-2"
                              alt=""
                              src={p.image}
                            />
                          )}
                          <div className="text-sm font-medium leading-snug">
                            {p.name}
                          </div>
                          <div className="mt-2 flex items-center justify-between gap-2">
                            <div>
                              <span className="text-sm font-semibold num">
                                {bath(unitPrice(p, "WHOLESALE"))}
                              </span>
                              <span className="block text-[10px] text-muted-foreground num">
                                {Number(p.retailPrice ?? 0) >
                                unitPrice(p, "WHOLESALE") ? (
                                  <>
                                    ราคาส่ง ·{" "}
                                    <span className="line-through">
                                      ปลีก {bath(Number(p.retailPrice ?? 0))}
                                    </span>
                                  </>
                                ) : (
                                  "ราคาส่ง"
                                )}
                              </span>
                            </div>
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

              {/* ปุ่มตะกร้าลอยบนมือถือ */}
              <button
                type="button"
                className="lg:hidden sticky bottom-2 z-10 flex items-center justify-between bg-primary text-primary-foreground rounded-xl px-4 py-3 shadow-lg font-medium"
                onClick={() =>
                  document.getElementById("ws-cart")?.scrollIntoView()
                }
              >
                <span className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4" />
                  ตะกร้า ({fmt(itemCount)})
                </span>
                <span className="num font-semibold">{bath(total)}</span>
              </button>

              {/* ขวา: ตะกร้าขายส่ง (เหมือน /pos + เลือกลูกค้า + พิมพ์จำนวนตรง ๆ) */}
              <Card
                id="ws-cart"
                className="lg:col-span-4 self-start lg:sticky lg:top-3 lg:max-h-[85vh] lg:overflow-auto"
              >
                <div className="flex items-center gap-2 border-b px-4 py-3">
                  <ShoppingCart className="h-4 w-4 text-primary" />
                  <span className="font-semibold text-sm">ตะกร้าขายส่ง</span>
                  {itemCount > 0 && (
                    <Badge variant="secondary" className="num">
                      {fmt(itemCount)}
                    </Badge>
                  )}
                  <div className="ml-auto flex items-center gap-1.5">
                    {cartItems.length > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 px-2 text-muted-foreground hover:text-destructive"
                        disabled={create.isPending}
                        onClick={async () => {
                          const ok = await confirm({
                            title: "ล้างตะกร้า?",
                            description: `ต้องการลบสินค้าทั้งหมด ${fmt(itemCount)} ชิ้นออกจากตะกร้าหรือไม่`,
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
                      disabled={
                        create.isPending ||
                        (!cartItems.length && !held[outlet])
                      }
                      onClick={() => {
                        const old = held[outlet];
                        setHeld((prev) => {
                          const next = { ...prev };
                          if (cartItems.length) {
                            next[outlet] = { cart, customerId };
                          } else {
                            delete next[outlet];
                          }
                          return next;
                        });
                        setCart(() => old?.cart ?? {});
                        setCustomerId(old?.customerId ?? "");
                        setCash((prev) => ({ ...prev, [outlet]: "" }));
                      }}
                    >
                      {held[outlet] ? (
                        cartItems.length ? (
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
                  {/* จุดต่างสำคัญของขายส่ง: บังคับเลือกลูกค้า / ตัวแทน */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted-foreground">
                      ลูกค้า / ตัวแทน{" "}
                      <span className="text-destructive">*</span>
                    </label>
                    <Select value={customerId} onValueChange={setCustomerId}>
                      <SelectTrigger>
                        <SelectValue placeholder="เลือกลูกค้าหรือตัวแทน" />
                      </SelectTrigger>
                      <SelectContent>
                        {(customers ?? []).map((c: any) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.name} · {CUSTOMER_TYPE_LABEL[c.type] ?? c.type}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {cartItems.length === 0 && (
                    <div className="py-8 text-center space-y-1.5">
                      <ShoppingCart className="h-8 w-8 mx-auto text-muted-foreground/40" />
                      <p className="text-sm text-muted-foreground">
                        ยังไม่มีสินค้า
                      </p>
                      <p className="text-xs text-muted-foreground/80">
                        กดเลือกเมนูทางซ้าย หรือสแกนบาร์โค้ดเพื่อเริ่มขายส่ง
                      </p>
                    </div>
                  )}

                  <div className="space-y-2">
                    {cartItems.map(({ product, qty }) => {
                      const avail = stockOf[product.id] ?? 0;
                      const unit = unitPrice(product, "WHOLESALE");
                      return (
                        <div
                          key={product.id}
                          className="flex items-center gap-2 rounded-lg border bg-background/60 p-2"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="text-sm font-medium truncate">
                              {product.name}
                            </div>
                            <div className="text-xs text-muted-foreground num">
                              {bath(unit)} / ชิ้น
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => setItemQty(product.id, qty - 1)}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </Button>
                            <Input
                              type="number"
                              min={1}
                              max={avail || undefined}
                              value={qty}
                              onChange={(e) =>
                                setItemQty(product.id, Number(e.target.value))
                              }
                              className="h-7 w-14 text-center num px-1"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              className="h-7 w-7"
                              disabled={create.isPending || qty >= avail}
                              onClick={() => setItemQty(product.id, qty + 1)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                          <div className="w-16 text-right text-sm font-semibold num">
                            {bath(unit * qty)}
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                            onClick={() => setItemQty(product.id, 0)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>

                  {hasShortage && (
                    <p role="alert" className="text-destructive text-sm">
                      จำนวนเกินยอดพร้อมขาย กรุณาลดจำนวนสินค้า
                    </p>
                  )}

                  <div className="rounded-xl bg-muted/60 p-3 text-sm">
                    <div className="flex justify-between items-baseline font-semibold">
                      <span>ยอดสุทธิ (ราคาส่ง)</span>
                      <span className="num text-xl text-primary">
                        {bath(total)}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-xs font-medium text-muted-foreground">
                      วิธีชำระเงิน
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {PAY_METHODS.map(({ id, label, icon: Icon }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setPaymentMethod(id)}
                          className={`flex flex-col items-center justify-center gap-1 rounded-lg border py-2 px-1 text-xs font-medium transition-colors ${
                            paymentMethod === id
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

                  {paymentMethod === "CASH" && (
                    <div className="space-y-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={tender}
                        onChange={(e) =>
                          setCash((prev) => ({
                            ...prev,
                            [outlet]: e.target.value,
                          }))
                        }
                        placeholder="เงินรับ (เว้นว่างเมื่อรับพอดี)"
                      />
                      {total > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-7 px-2.5 text-xs"
                            onClick={() =>
                              setCash((prev) => ({
                                ...prev,
                                [outlet]: String(total),
                              }))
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
                                setCash((prev) => ({
                                  ...prev,
                                  [outlet]: String(amt),
                                }))
                              }
                            >
                              {bath(amt)}
                            </Button>
                          ))}
                        </div>
                      )}
                      {tender && (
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
                    disabled={!canSubmit || create.isPending}
                    onClick={async () => {
                      const ok = await confirm({
                        title: "ยืนยันบันทึกใบสั่งขายส่ง?",
                        description: `ลูกค้า: ${selectedCustomer?.name ?? "—"} · ${PAY_LABEL[paymentMethod]} · ยอดสุทธิ ${bath(total)} · ระบบจะตัดสต๊อกแบบ FEFO`,
                        confirmText: "บันทึกขายส่ง",
                      });
                      if (ok) create.mutate(requestKey);
                    }}
                  >
                    {!shift?.active
                      ? "เปิดกะก่อนบันทึกขายส่ง"
                      : !customerId
                        ? "เลือกลูกค้าก่อนบันทึก"
                        : create.isPending
                          ? "กำลังบันทึก…"
                          : "บันทึกขายส่ง"}
                  </Button>
                </CardContent>
              </Card>
            </div>
          )}
        </TabsContent>

        <TabsContent value="history" className="mt-0">
          {historyCard}
        </TabsContent>
      </Tabs>

      {detailDialog}
    </div>
  );
}
