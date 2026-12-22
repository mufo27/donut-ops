"use client";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { hasPerm } from "@/lib/rbac";
import { fmt, dt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";

const MV: Record<string, { v: any; t: string }> = {
  IN: { v: "success", t: "รับเข้า" },
  OUT: { v: "destructive", t: "จ่ายออก" },
  ADJUST: { v: "secondary", t: "ปรับ" },
  WASTE: { v: "warning", t: "ของเสีย" },
  PRODUCE_IN: { v: "success", t: "ผลิตเข้า" },
  TRANSFER_OUT: { v: "muted", t: "ส่งออก" },
  TRANSFER_IN: { v: "muted", t: "รับโอน" },
};

export default function StockPage() {
  const outlet = useOutlet();
  const qc = useQueryClient();
  const { data: session } = useSession();
  const canAdjust = hasPerm(
    (session?.user as any)?.permissions,
    "stock.adjust",
  );
  const [type, setType] = useState("");
  const [adj, setAdj] = useState<any>(null);
  const [form, setForm] = useState<any>({ mode: "set", value: 0, reason: "" });
  const { data: levels, isLoading } = useQuery({
    queryKey: ["stock", outlet, type],
    queryFn: () =>
      api(
        `/stock?${type ? `itemType=${type}&` : ""}${outlet ? `outletId=${outlet}` : ""}`,
      ),
  });
  const { data: moves } = useQuery({
    queryKey: ["moves", outlet],
    queryFn: () =>
      api(`/stock/movements${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const pgLevels = usePagination((levels ?? []) as any[], 12);
  const pgMoves = usePagination((moves ?? []) as any[], 15);

  const save = useMutation({
    mutationFn: () =>
      api("/stock/adjust", {
        method: "POST",
        body: JSON.stringify({
          outletId: adj.outletId,
          itemType: adj.itemType,
          ingredientId: adj.ingredientId,
          productId: adj.productId,
          ...form,
        }),
      }),
    onSuccess: () => {
      toast.success("ปรับสต๊อกแล้ว");
      setAdj(null);
      qc.invalidateQueries({ queryKey: ["stock"] });
      qc.invalidateQueries({ queryKey: ["moves"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">สต๊อก</h1>
        <p className="text-sm text-muted-foreground mt-1">
          ระดับคงเหลือแยกตามสาขา · ประวัติ movement
        </p>
      </div>
      <Tabs defaultValue="levels">
        <TabsList>
          <TabsTrigger value="levels">ระดับสต๊อก</TabsTrigger>
          <TabsTrigger value="moves">ประวัติ</TabsTrigger>
        </TabsList>
        <TabsContent value="levels">
          <Card>
            <div className="flex items-center gap-3 border-b px-5 py-3">
              <div className="text-sm font-semibold">ระดับสต๊อกปัจจุบัน</div>
              <Select value={type} onValueChange={setType}>
                <SelectTrigger className="w-40 ml-auto">
                  <SelectValue placeholder="ทุกชนิด" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="">ทุกชนิด</SelectItem>
                  <SelectItem value="INGREDIENT">วัตถุดิบ</SelectItem>
                  <SelectItem value="PRODUCT">สินค้า</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>สาขา</TableHead>
                  <TableHead>รายการ</TableHead>
                  <TableHead>ชนิด</TableHead>
                  <TableHead className="text-right">คงเหลือ</TableHead>
                  <TableHead className="text-right">จุดสั่งซื้อ</TableHead>
                  <TableHead>หมดอายุ</TableHead>
                  {canAdjust && <TableHead className="text-right" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pgLevels.slice.map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-muted-foreground">
                      {r.outlet}
                    </TableCell>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell>
                      <Badge variant="muted">
                        {r.itemType === "INGREDIENT" ? "วัตถุดิบ" : "สินค้า"}
                      </Badge>
                    </TableCell>
                    <TableCell
                      className={`text-right num ${r.low ? "text-destructive font-semibold" : ""}`}
                    >
                      {fmt(r.qty, 2)} {r.unit}
                    </TableCell>
                    <TableCell className="text-right num text-muted-foreground">
                      {r.reorder ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {r.expiryDate ?? "—"}
                    </TableCell>
                    {canAdjust && (
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setAdj(r);
                            setForm({ mode: "set", value: r.qty, reason: "" });
                          }}
                        >
                          ปรับ
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
                {!isLoading && (levels ?? []).length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={canAdjust ? 7 : 6}
                      className="text-center text-muted-foreground py-8"
                    >
                      ไม่มีข้อมูล
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Pager page={pgLevels.page} pages={pgLevels.pages} total={pgLevels.total} onPage={pgLevels.setPage} />
          </Card>
        </TabsContent>
        <TabsContent value="moves">
          <Card>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>เวลา</TableHead>
                  <TableHead>สาขา</TableHead>
                  <TableHead>รายการ</TableHead>
                  <TableHead>ประเภท</TableHead>
                  <TableHead className="text-right">จำนวน</TableHead>
                  <TableHead>อ้างอิงเอกสาร</TableHead>
                  <TableHead>ผู้ทำ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pgMoves.slice.map((m: any) => (
                  <TableRow key={m.id}>
                    <TableCell className="text-muted-foreground text-xs">
                      {dt(m.createdAt)}
                    </TableCell>
                    <TableCell>{m.outlet}</TableCell>
                    <TableCell className="font-medium">{m.name}</TableCell>
                    <TableCell>
                      <Badge variant={MV[m.type]?.v}>{MV[m.type]?.t}</Badge>
                    </TableCell>
                    <TableCell className="text-right num">
                      {fmt(m.qty, 2)}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs font-mono">
                      {m.refId ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {m.user}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={pgMoves.page} pages={pgMoves.pages} total={pgMoves.total} onPage={pgMoves.setPage} />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={!!adj} onOpenChange={(o) => !o && setAdj(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ปรับสต๊อก: {adj?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium">วิธี</label>
              <Select
                value={form.mode}
                onValueChange={(v) => setForm({ ...form, mode: v })}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="set">ตั้งจำนวนจริง (stocktake)</SelectItem>
                  <SelectItem value="delta">เพิ่ม/ลด</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="text-sm font-medium">จำนวน</label>
              <Input
                type="number"
                className="mt-1"
                value={form.value}
                onChange={(e) =>
                  setForm({ ...form, value: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className="text-sm font-medium">เหตุผล</label>
              <Input
                className="mt-1"
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setAdj(null)}>
              ยกเลิก
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              บันทึก
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
