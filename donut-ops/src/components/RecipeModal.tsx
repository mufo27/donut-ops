"use client";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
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
import { Plus, Trash2 } from "lucide-react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { bath } from "@/lib/utils";
import { toast } from "sonner";

export default function RecipeModal({
  product,
  onClose,
  canWrite,
}: {
  product: any;
  onClose: () => void;
  canWrite: boolean;
}) {
  const [rows, setRows] = useState<any[]>([]);
  const { data: ingredients } = useQuery({
    queryKey: ["ingredients"],
    queryFn: () => api("/ingredients"),
    enabled: !!product,
  });
  const { data: recipe } = useQuery({
    queryKey: ["recipe", product?.id],
    queryFn: () => api(`/products/${product.id}/recipe`),
    enabled: !!product,
  });
  useEffect(() => {
    if (recipe?.items)
      setRows(
        recipe.items.map((i: any) => ({
          ingredientId: i.ingredientId,
          quantity: Number(i.quantity),
        })),
      );
  }, [recipe]);

  const save = useMutation({
    mutationFn: () =>
      api(`/products/${product.id}/recipe`, {
        method: "PUT",
        body: JSON.stringify({ items: rows }),
      }),
    onSuccess: () => {
      toast.success("บันทึกสูตรแล้ว");
      onClose();
    },
    onError: (e: any) => toast.error(e.message),
  });

  const opts = (ingredients ?? []).map((i: any) => ({
    value: i.id,
    label: `${i.name} (${i.unit?.name})`,
  }));
  const costOf = (id: string) =>
    Number((ingredients ?? []).find((i: any) => i.id === id)?.costPerUnit ?? 0);
  const cogs = rows.reduce(
    (s, r) => s + (r.quantity || 0) * costOf(r.ingredientId),
    0,
  );

  return (
    <Dialog open={!!product} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>สูตร (BOM): {product?.name}</DialogTitle>
        </DialogHeader>
        <div className="rounded-lg bg-muted/50 px-4 py-2.5 text-sm">
          COGS/ชิ้น <span className="num font-semibold">{bath(cogs)}</span> ·
          ราคาขายปลีก {bath(Number(product?.retailPrice))} · กำไรขั้นต้น ~
          <span className="num font-semibold text-success">
            {bath(Number(product?.retailPrice) - cogs)}
          </span>
        </div>
        <div className="space-y-2">
          <div className="grid grid-cols-[1fr_120px_40px] gap-2 text-xs text-muted-foreground font-medium px-1">
            <span>วัตถุดิบ</span>
            <span>ปริมาณ/ชิ้น</span>
            <span />
          </div>
          {rows.map((r, i) => (
            <div
              key={i}
              className="grid grid-cols-[1fr_120px_40px] gap-2 items-center"
            >
              <Select
                value={r.ingredientId}
                onValueChange={(v) => {
                  const n = [...rows];
                  n[i].ingredientId = v;
                  setRows(n);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="เลือกวัตถุดิบ" />
                </SelectTrigger>
                <SelectContent>
                  {opts.map((o: any) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                value={r.quantity}
                onChange={(e) => {
                  const n = [...rows];
                  n[i].quantity = Number(e.target.value);
                  setRows(n);
                }}
                disabled={!canWrite}
              />
              <Button
                variant="ghost"
                size="icon"
                className="text-destructive"
                onClick={() => setRows(rows.filter((_, x) => x !== i))}
                disabled={!canWrite}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          ))}
          {canWrite && (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setRows([...rows, { ingredientId: "", quantity: 1 }])
              }
            >
              <Plus /> เพิ่มวัตถุดิบ
            </Button>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            ปิด
          </Button>
          {canWrite && (
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              บันทึกสูตร
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
