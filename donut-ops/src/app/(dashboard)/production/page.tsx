"use client";
import { useState } from "react";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Factory, AlertTriangle } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { bath, fmt, dt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";

export default function ProductionPage() {
  const qc = useQueryClient();
  const [hubId, setHubId] = useState("");
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState(50);
  const { data: hubs } = useQuery({
    queryKey: ["hubs"],
    queryFn: () => api("/outlets/hubs"),
  });
  const { data: products } = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
  });
  const { data: batches } = useQuery({
    queryKey: ["batches", hubId],
    queryFn: () =>
      api(`/production-batches${hubId ? `?outletId=${hubId}` : ""}`),
  });
  const { data: recipe } = useQuery({
    queryKey: ["recipe", productId],
    queryFn: () => api(`/products/${productId}/recipe`),
    enabled: !!productId,
  });
  const { data: stock } = useQuery({
    queryKey: ["stock", hubId, "INGREDIENT"],
    queryFn: () => api(`/stock?itemType=INGREDIENT&outletId=${hubId}`),
    enabled: !!hubId,
  });

  const hub = hubId || hubs?.[0]?.id || "";
  const pg = usePagination(batches ?? [], 10);
  const stockOf: Record<string, number> = {};
  for (const s of stock ?? []) stockOf[s.name] = s.qty;
  const lines = (recipe?.items ?? []).map((r: any) => {
    const need = Number(r.quantity) * qty;
    const have = stockOf[r.ingredient.name] ?? 0;
    return {
      name: r.ingredient.name,
      unit: r.ingredient.unit?.name,
      need,
      have,
      ok: have >= need,
    };
  });
  const costPerUnit = (recipe?.items ?? []).reduce(
    (s: number, r: any) =>
      s + Number(r.quantity) * Number(r.ingredient.costPerUnit),
    0,
  );
  const anyShort = lines.some((l: any) => !l.ok);

  const produce = useMutation({
    mutationFn: () =>
      api("/production-batches", {
        method: "POST",
        body: JSON.stringify({ outletId: hub, productId, qtyProduced: qty }),
      }),
    onSuccess: (r: any) => {
      toast.success(`ผลิตสำเร็จ ${r.code} · ต้นทุน ${bath(r.costTotal)}`);
      qc.invalidateQueries({ queryKey: ["batches"] });
      qc.invalidateQueries({ queryKey: ["stock"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">
          การผลิต (ศูนย์ผลิต)
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          ผลิต batch → หักวัตถุดิบตามสูตร → เพิ่มสินค้าพร้อมขายที่ hub
        </p>
      </div>
      <div className="grid lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5">
          <CardContent className="p-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">ศูนย์ผลิต</label>
                <Select value={hub} onValueChange={setHubId}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="เลือก hub" />
                  </SelectTrigger>
                  <SelectContent>
                    {(hubs ?? []).map((h: any) => (
                      <SelectItem key={h.id} value={h.id}>
                        {h.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium">สินค้า</label>
                <Select value={productId} onValueChange={setProductId}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="เลือกสินค้า" />
                  </SelectTrigger>
                  <SelectContent>
                    {(products ?? []).map((p: any) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <label className="text-sm font-medium">จำนวนผลิต (ชิ้น)</label>
              <Input
                type="number"
                className="mt-1"
                value={qty}
                onChange={(e) => setQty(Number(e.target.value) || 0)}
              />
            </div>
            {productId && (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>วัตถุดิบ</TableHead>
                      <TableHead className="text-right">ต้องใช้</TableHead>
                      <TableHead className="text-right">คงเหลือ</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lines.map((l: any, i: number) => (
                      <TableRow key={i}>
                        <TableCell>{l.name}</TableCell>
                        <TableCell className="text-right num">
                          {fmt(l.need, 2)} {l.unit}
                        </TableCell>
                        <TableCell
                          className={`text-right num ${l.ok ? "" : "text-destructive font-semibold"}`}
                        >
                          {fmt(l.have, 2)}{" "}
                          {!l.ok && (
                            <AlertTriangle className="inline h-3.5 w-3.5" />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <div className="text-sm text-muted-foreground">
                  ต้นทุน/ชิ้น{" "}
                  <span className="num font-semibold text-foreground">
                    {bath(costPerUnit)}
                  </span>{" "}
                  · รวม{" "}
                  <span className="num font-semibold text-foreground">
                    {bath(costPerUnit * qty)}
                  </span>
                </div>
                <Button
                  className="w-full"
                  disabled={anyShort || !hub || produce.isPending}
                  onClick={() => produce.mutate()}
                >
                  <Factory /> {produce.isPending ? "กำลังบันทึก…" : "บันทึก batch"}
                </Button>
                {anyShort && (
                  <p className="text-xs text-destructive">
                    วัตถุดิบไม่พอ — จัดซื้อ/รับของเข้า hub ก่อน
                  </p>
                )}
              </>
            )}
          </CardContent>
        </Card>
        <Card className="lg:col-span-7">
          <div className="border-b px-5 py-3.5 font-semibold text-sm">
            batch ย้อนหลัง
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>เลขที่</TableHead>
                <TableHead>สินค้า</TableHead>
                <TableHead className="text-right">จำนวน</TableHead>
                <TableHead className="text-right">ต้นทุน</TableHead>
                <TableHead>ผู้ผลิต</TableHead>
                <TableHead>เวลา</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pg.slice.map((b: any) => (
                <TableRow key={b.id}>
                  <TableCell className="font-medium">{b.code}</TableCell>
                  <TableCell>{b.product}</TableCell>
                  <TableCell className="text-right num">{fmt(b.qty)}</TableCell>
                  <TableCell className="text-right num">
                    {bath(b.cost)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {b.producedBy ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">
                    {dt(b.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager
            page={pg.page}
            pages={pg.pages}
            total={pg.total}
            onPage={pg.setPage}
            unit="batch"
          />
        </Card>
      </div>
    </div>
  );
}
