"use client";
import { PageHeader } from "@/components/PageHeader";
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
  ShoppingCart,
  ClipboardList,
  RotateCcw,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet, useViewScope } from "@/hooks/useOutlet";
import { scopeParams } from "@/lib/outletStore";
import { hasPerm } from "@/lib/rbac";
import { bath, dt, fmt } from "@/lib/utils";
import { toast } from "sonner";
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

export default function WholesalePage() {
  const outlet = useOutlet();
  const viewScope = useViewScope();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite = hasPerm(perms, "wholesale.write");

  const [tab, setTab] = useState("order");
  const [customerId, setCustomerId] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof PAY_METHODS)[number]["id"]>("TRANSFER");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [carts, setCarts] = useState<Record<string, Record<string, CartItem>>>(
    {},
  );
  const [detail, setDetail] = useState<any>(null);
  const requests = useRef(new Map<string, string>());

  const cart = outlet ? (carts[outlet] ?? {}) : {};
  const setCart = (
    change: (prev: Record<string, CartItem>) => Record<string, CartItem>,
  ) => {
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
    (s, c) => s + Number(c.product.wholesalePrice ?? 0) * c.qty,
    0,
  );
  const hasShortage = cartItems.some(
    (c) => !outlet || c.qty > (stockOf[c.product.id] ?? 0),
  );

  const requestKey = JSON.stringify([
    outlet,
    customerId,
    paymentMethod,
    cartItems.map((c) => [c.product.id, c.qty]),
  ]);

  const create = useMutation({
    mutationFn: () => {
      if (!outlet) throw new Error("กรุณาเลือกสาขาก่อน");
      if (!customerId) throw new Error("กรุณาเลือกลูกค้า / ตัวแทน");
      if (cartItems.length === 0) throw new Error("ยังไม่มีสินค้าในรายการ");
      if (!requests.current.has(requestKey)) {
        requests.current.set(requestKey, crypto.randomUUID());
      }
      return api("/sales", {
        method: "POST",
        body: JSON.stringify({
          outletId: outlet,
          orderType: "WHOLESALE",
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
      qc.invalidateQueries({ queryKey: ["sales-ws"] });
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["summary"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const addToCart = (p: any) => {
    if (!outlet) return toast.error("เลือกสาขาก่อน (มุมซ้ายบน)");
    const avail = stockOf[p.id] ?? 0;
    const cur = cart[p.id]?.qty ?? 0;
    if (avail <= cur) {
      return toast.error(`สต๊อกไม่พอ (คงเหลือ ${fmt(avail)})`);
    }
    setCart((prev) => ({
      ...prev,
      [p.id]: { product: p, qty: cur + 1 },
    }));
  };

  const setItemQty = (id: string, qty: number) => {
    if (!Number.isFinite(qty)) return;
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

  const canSubmit =
    !!outlet &&
    !!customerId &&
    cartItems.length > 0 &&
    !hasShortage &&
    !create.isPending;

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
              สร้างใบสั่งขายส่ง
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
          <div className="grid lg:grid-cols-12 gap-4 items-start">
            {/* ซ้าย: ค้นหา กรองหมวดหมู่ และเลือกสินค้า (สไตล์ POS) */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-3">
              <Card>
                <CardContent className="p-3.5 space-y-3">
                  <div className="relative">
                    <Search className="h-4 w-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      placeholder="ค้นหาชื่อสินค้า หรือ SKU…"
                      className="pl-9"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant={category === "" ? "default" : "outline"}
                      className="h-7 text-xs rounded-full"
                      onClick={() => setCategory("")}
                    >
                      ทั้งหมด
                    </Button>
                    {categories.map(([id, name]) => (
                      <Button
                        key={id}
                        size="sm"
                        variant={category === id ? "default" : "outline"}
                        className="h-7 text-xs rounded-full"
                        onClick={() => setCategory(id)}
                      >
                        {name}
                      </Button>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {!outlet && (
                <Card>
                  <CardContent className="py-8 text-center text-sm text-muted-foreground">
                    กรุณาเลือกสาขาที่มุมซ้ายบนก่อนเลือกสินค้า
                  </CardContent>
                </Card>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {filteredProducts.map((p: any) => {
                  const avail = outlet ? (stockOf[p.id] ?? 0) : 0;
                  const inCart = cart[p.id]?.qty ?? 0;
                  const disabled = !outlet || avail <= inCart;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => addToCart(p)}
                      className="group relative flex flex-col justify-between rounded-xl border bg-card p-3.5 text-left transition-all hover:border-primary/60 hover:shadow-sm disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:border-border disabled:hover:shadow-none"
                    >
                      {inCart > 0 && (
                        <Badge className="absolute -top-2 -right-2 h-6 min-w-6 justify-center px-1.5 num shadow-sm">
                          {fmt(inCart)}
                        </Badge>
                      )}
                      <div className="space-y-1">
                        <p className="font-medium text-sm leading-snug line-clamp-2">
                          {p.name}
                        </p>
                        {p.sku && (
                          <p className="text-[11px] text-muted-foreground num">
                            {p.sku}
                          </p>
                        )}
                      </div>
                      <div className="mt-3 flex items-end justify-between gap-2 pt-2 border-t">
                        <div>
                          <p className="text-sm font-semibold num text-primary">
                            {bath(Number(p.wholesalePrice ?? 0))}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            ราคาส่ง/ชิ้น
                          </p>
                        </div>
                        <Badge
                          variant={avail > 0 ? "outline" : "destructive"}
                          className="text-[10px] px-1.5 py-0 num whitespace-nowrap"
                        >
                          {avail > 0 ? `เหลือ ${fmt(avail)}` : "หมด"}
                        </Badge>
                      </div>
                    </button>
                  );
                })}
              </div>

              {filteredProducts.length === 0 && (
                <Card>
                  <CardContent className="py-10 text-center text-sm text-muted-foreground">
                    ไม่พบสินค้าที่ตรงกับเงื่อนไขการค้นหา
                  </CardContent>
                </Card>
              )}
            </div>

            {/* ขวา: ตะกร้าขายส่ง (พิมพ์จำนวนมากได้ + เลือกลูกค้า + วิธีชำระ) */}
            <Card className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-4">
              <div className="flex items-center justify-between border-b px-4 py-3">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <ShoppingCart className="h-4 w-4 text-primary" />
                  ใบสั่งขายส่ง
                  {itemCount > 0 && (
                    <Badge variant="secondary" className="num">
                      {fmt(itemCount)} ชิ้น
                    </Badge>
                  )}
                </div>
                {cartItems.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 px-2 text-xs text-muted-foreground"
                    onClick={() => setCart(() => ({}))}
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" />
                    ล้าง
                  </Button>
                )}
              </div>

              <CardContent className="p-4 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    ลูกค้า / ตัวแทน <span className="text-destructive">*</span>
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

                <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                  {cartItems.length === 0 ? (
                    <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">
                      กดเลือกสินค้าทางซ้ายเพื่อเพิ่มลงรายการ
                    </div>
                  ) : (
                    cartItems.map(({ product, qty }) => {
                      const avail = stockOf[product.id] ?? 0;
                      const unit = Number(product.wholesalePrice ?? 0);
                      const over = qty > avail;
                      return (
                        <div
                          key={product.id}
                          className="rounded-lg border p-2.5 space-y-2 bg-muted/20"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-medium leading-tight truncate">
                                {product.name}
                              </p>
                              <p className="text-[11px] text-muted-foreground num">
                                {bath(unit)} / ชิ้น · เหลือ {fmt(avail)}
                              </p>
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                              onClick={() => setItemQty(product.id, 0)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                          <div className="flex items-center justify-between gap-2">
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
                                className="h-7 w-16 text-center num px-1"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="h-7 w-7"
                                disabled={qty >= avail}
                                onClick={() => setItemQty(product.id, qty + 1)}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <span className="text-sm font-semibold num">
                              {bath(unit * qty)}
                            </span>
                          </div>
                          {over && (
                            <p className="text-[11px] text-destructive">
                              จำนวนเกินสต๊อกคงเหลือ ({fmt(avail)})
                            </p>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted-foreground">
                    วิธีชำระเงิน
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {PAY_METHODS.map((m) => {
                      const Icon = m.icon;
                      const active = paymentMethod === m.id;
                      return (
                        <Button
                          key={m.id}
                          type="button"
                          variant={active ? "default" : "outline"}
                          size="sm"
                          className="h-9 text-xs gap-1.5"
                          onClick={() => setPaymentMethod(m.id)}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          {m.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5 border-t pt-3 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>จำนวนรายการ</span>
                    <span className="num">
                      {fmt(cartItems.length)} SKU · {fmt(itemCount)} ชิ้น
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline font-semibold">
                    <span>ยอดสุทธิ</span>
                    <span className="num text-xl text-primary">
                      {bath(total)}
                    </span>
                  </div>
                </div>

                <Button
                  className="w-full h-10"
                  disabled={!canSubmit}
                  onClick={() => create.mutate()}
                >
                  {create.isPending ? "กำลังบันทึก…" : "บันทึกใบสั่งขายส่ง"}
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="history" className="mt-0">
          {historyCard}
        </TabsContent>
      </Tabs>

      {detailDialog}
    </div>
  );
}
