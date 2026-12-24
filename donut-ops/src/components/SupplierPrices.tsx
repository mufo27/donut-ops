"use client";
import { queryFailure } from "@/components/QueryStatus";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { fmt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";

// ราคาซื้อต่อสินค้าของซัพพลายเออร์ (ใช้เติมราคาตอนสร้าง PO อัตโนมัติ)
export default function SupplierPrices({
  canWrite,
  canRead,
}: {
  canWrite: boolean;
  canRead: boolean;
}) {
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [supplierId, setSupplierId] = useState("");
  const [edits, setEdits] = useState<Record<string, string>>({});

  const suppliersQueryState = useQuery({
    queryKey: ["suppliers"],
    queryFn: () => api("/suppliers"),
  });
  const { data: suppliers } = suppliersQueryState;
  const productsQueryState = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
  });
  const { data: products } = productsQueryState;
  const pricesQueryState = useQuery({
    queryKey: ["supplier-prices", supplierId],
    queryFn: () => api(`/suppliers/${supplierId}/products`),
    enabled: canRead && !!supplierId,
  });
  const { data: prices } = pricesQueryState;

  const priceMap = new Map(
    ((prices ?? []) as any[]).map((p) => [p.productId, p]),
  );
  const rows = ((products ?? []) as any[]).map((p) => ({
    ...p,
    unitCost: edits[p.id] ?? priceMap.get(p.id)?.unitCost ?? "",
    saved: priceMap.has(p.id),
  }));
  const pg = usePagination(rows, 12);

  const save = useMutation({
    mutationFn: () => {
      const items = Object.entries(edits)
        .filter(([, v]) => v !== "" && Number(v) >= 0)
        .map(([productId, v]) => ({ productId, unitCost: Number(v) }));
      if (!items.length) throw new Error("ยังไม่ได้แก้ราคาใด");
      return api(`/suppliers/${supplierId}/products`, {
        method: "PUT",
        body: JSON.stringify({ items }),
      });
    },
    onSuccess: () => {
      toast.success("บันทึกราคาซื้อแล้ว");
      setEdits({});
      qc.invalidateQueries({ queryKey: ["supplier-prices", supplierId] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const failure = queryFailure([
    suppliersQueryState,
    productsQueryState,
    pricesQueryState,
  ]);
  if (failure) return failure;
  return (
    <Card>
      <div className="flex items-center gap-3 border-b px-5 py-3 flex-wrap">
        <div className="text-sm font-semibold">ราคาซื้อต่อสินค้า</div>
        <Select
          value={supplierId}
          onValueChange={(v) => {
            setSupplierId(v);
            setEdits({});
          }}
        >
          <SelectTrigger className="w-64 ml-auto">
            <SelectValue placeholder="เลือกซัพพลายเออร์" />
          </SelectTrigger>
          <SelectContent>
            {((suppliers ?? []) as any[]).map((s) => (
              <SelectItem key={s.id} value={s.id}>
                {s.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {canWrite && (
          <Button
            size="sm"
            onClick={async () => {
              const ok = await confirm({
                title: "บันทึกราคาซื้อที่แก้ไข?",
                description: "ราคาซื้อที่แก้ไว้จะถูกบันทึกและใช้เป็นทุนอ้างอิงตอนสร้าง PO",
                confirmText: "บันทึก",
              });
              if (ok) save.mutate();
            }}
            disabled={
              save.isPending || !supplierId || !Object.keys(edits).length
            }
          >
            บันทึกราคาที่แก้
          </Button>
        )}
      </div>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>SKU</TableHead>
            <TableHead>สินค้า</TableHead>
            <TableHead className="text-right">ราคาทุนอ้างอิง</TableHead>
            <TableHead className="text-right">ราคาซื้อรายนี้</TableHead>
            <TableHead>สถานะ</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {!supplierId && (
            <TableRow>
              <TableCell
                colSpan={5}
                className="text-center text-muted-foreground py-8"
              >
                เลือกซัพพลายเออร์ก่อน
              </TableCell>
            </TableRow>
          )}
          {supplierId &&
            pg.slice.map((p: any) => (
              <TableRow key={p.id}>
                <TableCell className="font-mono text-xs">{p.sku}</TableCell>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell className="text-right num text-muted-foreground">
                  {fmt(Number(p.costPrice ?? 0), 2)}
                </TableCell>
                <TableCell className="text-right">
                  {canWrite ? (
                    <Input
                      type="number"
                      className="w-28 ml-auto text-right"
                      value={p.unitCost}
                      onChange={(e) =>
                        setEdits({ ...edits, [p.id]: e.target.value })
                      }
                    />
                  ) : (
                    <span className="num">
                      {p.unitCost === "" ? "—" : fmt(Number(p.unitCost), 2)}
                    </span>
                  )}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {!canRead
                    ? "กรอกราคาใหม่ได้"
                    : p.saved
                      ? "ตั้งราคาแล้ว"
                      : "ยังไม่ตั้ง"}
                </TableCell>
              </TableRow>
            ))}
        </TableBody>
      </Table>
      {supplierId && (
        <Pager
          page={pg.page}
          pages={pg.pages}
          total={pg.total}
          onPage={pg.setPage}
        />
      )}
    </Card>
  );
}
