"use client";
import { queryFailure } from "@/components/QueryStatus";
import { PageHeader } from "@/components/PageHeader";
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
import { Plus, RefreshCw, Send } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { api } from "@/lib/client";
import { useOutlet } from "@/hooks/useOutlet";
import { hasPerm } from "@/lib/rbac";
import { fmt } from "@/lib/utils";
import { toast } from "sonner";
import { usePagination, Pager } from "@/components/Pager";
import { useConfirm } from "@/components/confirm";
import { SearchInput, useSearch } from "@/components/Search";

export default function ReplenishmentPage() {
  const outlet = useOutlet();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite = hasPerm(perms, "replenishment.write");

  const [selected, setSelected] = useState<string[]>([]);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState<any>({
    productId: "",
    minQty: 10,
    maxQty: 50,
  });

  const mineQueryState = useQuery({
    queryKey: ["outlets-mine"],
    queryFn: () => api<{ global: boolean; outlets: any[] }>("/outlets/mine"),
  });
  const { data: mine } = mineQueryState;
  const targetOutlet =
    outlet ??
    (mine?.outlets ?? []).find((o: any) => o.type !== "DISTRIBUTION_CENTER")
      ?.id;

  const [days, setDays] = useState(7);
  const [horizon, setHorizon] = useState(0);
  const suggestionsQueryState = useQuery({
    queryKey: ["replenish-suggest", targetOutlet, days, horizon],
    queryFn: () =>
      api(
        `/replenishment/suggest?outletId=${targetOutlet}&days=${days}&horizon=${horizon}`,
      ),
    enabled: !!targetOutlet,
  });
  const { data: suggestions } = suggestionsQueryState;
  const rulesQueryState = useQuery({
    queryKey: ["replenish-rules", outlet],
    queryFn: () =>
      api(`/replenishment/rules${outlet ? `?outletId=${outlet}` : ""}`),
  });
  const { data: rules } = rulesQueryState;
  const productsQueryState = useQuery({
    queryKey: ["products"],
    queryFn: () => api("/products"),
    enabled: canWrite,
  });
  const { data: products } = productsQueryState;

  const sug = (suggestions ?? []) as any[];
  const sSug = useSearch(sug);
  const pgSug = usePagination(sSug.rows, 12, sSug.q);
  const ruleRows = (rules ?? []) as any[];
  const sRules = useSearch(ruleRows);
  const pgRules = usePagination(sRules.rows, 12, sRules.q);

  const generate = useMutation({
    mutationFn: () => {
      const items = sug
        .filter((s) => selected.includes(s.productId) && s.suggestedQty > 0)
        .map((s) => ({ productId: s.productId, qty: s.suggestedQty }));
      return api("/replenishment/generate", {
        method: "POST",
        body: JSON.stringify({ outletId: targetOutlet, items }),
      });
    },
    onSuccess: (r: any) => {
      toast.success(`ร่างใบขอสินค้า ${r.code} แล้ว (ที่มา: ระบบเสนอ) — รอ DC อนุมัติ`);
      setSelected([]);
      qc.invalidateQueries({ queryKey: ["replenish-suggest"] });
      qc.invalidateQueries({ queryKey: ["stock-requests"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const saveRule = useMutation({
    mutationFn: () =>
      api("/replenishment/rules", {
        method: "POST",
        body: JSON.stringify({
          outletId: targetOutlet,
          productId: ruleForm.productId,
          minQty: Number(ruleForm.minQty),
          maxQty: Number(ruleForm.maxQty),
        }),
      }),
    onSuccess: () => {
      toast.success("บันทึกกฎเติมสต๊อกแล้ว");
      setRuleOpen(false);
      setRuleForm({ productId: "", minQty: 10, maxQty: 50 });
      qc.invalidateQueries({ queryKey: ["replenish-rules"] });
      qc.invalidateQueries({ queryKey: ["replenish-suggest"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const delRule = useMutation({
    mutationFn: (id: string) =>
      api(`/replenishment/rules/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      toast.success("ลบกฎแล้ว");
      qc.invalidateQueries({ queryKey: ["replenish-rules"] });
      qc.invalidateQueries({ queryKey: ["replenish-suggest"] });
    },
    onError: (e: any) => toast.error(e.message),
  });

  const failure = queryFailure([
    mineQueryState,
    suggestionsQueryState,
    rulesQueryState,
    productsQueryState,
  ]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <PageHeader />
          <p className="text-sm text-muted-foreground mt-1">
            หักยอดพร้อมขายและของกำลังมา · โหมดคาดการณ์ใช้ยอดเฉลี่ย × จำนวนวัน บวกขั้นต่ำ
            และปัดตามแพ็กเมื่อไม่เกินเพดาน
          </p>
        </div>
        {canWrite && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setRuleOpen(true)}
              disabled={!targetOutlet}
            >
              <Plus /> ตั้งกฎ min/max
            </Button>
            <Button
              onClick={async () => {
                const ok = await confirm({
                  title: `ร่างใบขอสินค้า ${selected.length} รายการ?`,
                  description: "ระบบจะสร้าง SR (ที่มา: ระบบเสนอ) ส่งให้ DC อนุมัติต่อ",
                  confirmText: "ร่างใบขอ",
                });
                if (ok) generate.mutate();
              }}
              disabled={generate.isPending || !selected.length}
            >
              <Send /> ร่างใบขอสินค้า ({selected.length})
            </Button>
          </div>
        )}
      </div>

      <Tabs defaultValue="suggest">
        <TabsList>
          <TabsTrigger value="suggest">คำแนะนำ</TabsTrigger>
          <TabsTrigger value="rules">กฎ min/max</TabsTrigger>
        </TabsList>
        <TabsContent value="suggest">
          <Card>
            <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
              <div className="text-sm font-semibold">
                คำแนะนำเติมสต๊อก {targetOutlet ? "" : "· เลือกสาขาก่อน"}
              </div>
              {sug.length > 0 && (
                <SearchInput
                  value={sSug.q}
                  onChange={sSug.setQ}
                  placeholder="ค้นหาสินค้า…"
                  className="w-52"
                />
              )}
            </div>
            <div className="flex flex-wrap gap-4 p-4 text-sm">
              <label>
                ยอดขายย้อนหลัง{" "}
                <select
                  className="rounded border bg-background p-1"
                  value={days}
                  onChange={(e) => {
                    setSelected([]);
                    setDays(+e.target.value);
                  }}
                >
                  {[7, 14, 30].map((d) => (
                    <option key={d} value={d}>
                      {d} วัน
                    </option>
                  ))}
                </select>
              </label>
              <label>
                เป้าหมาย{" "}
                <select
                  className="rounded border bg-background p-1"
                  value={horizon}
                  onChange={(e) => {
                    setSelected([]);
                    setHorizon(+e.target.value);
                  }}
                >
                  <option value={0}>เติมถึงค่าสูงสุด</option>
                  {[1, 3, 7].map((d) => (
                    <option key={d} value={d}>
                      คาดการณ์ {d} วัน
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  {canWrite && <TableHead className="w-10" />}
                  <TableHead>สินค้า</TableHead>
                  <TableHead className="text-right">พร้อมขาย</TableHead>
                  <TableHead className="text-right">กำลังมา</TableHead>
                  <TableHead className="text-right">min/max</TableHead>
                  <TableHead className="text-right">ขายเฉลี่ย/วัน</TableHead>
                  <TableHead className="text-right">แนะนำขอ</TableHead>
                  <TableHead>สถานะ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pgSug.slice.map((s: any) => (
                  <TableRow key={s.productId}>
                    {canWrite && (
                      <TableCell>
                        <input
                          type="checkbox"
                          disabled={s.suggestedQty <= 0}
                          checked={selected.includes(s.productId)}
                          onChange={(e) =>
                            setSelected(
                              e.target.checked
                                ? [...selected, s.productId]
                                : selected.filter((x) => x !== s.productId),
                            )
                          }
                        />
                      </TableCell>
                    )}
                    <TableCell className="font-medium">{s.name}</TableCell>
                    <TableCell className="text-right num">
                      {fmt(s.onHand, 0)}
                      {s.expired > 0 && (
                        <div className="text-xs text-destructive">
                          หมดอายุ {s.expired}
                        </div>
                      )}
                      {s.expiring > 0 && (
                        <div className="text-xs">ใกล้หมดอายุ {s.expiring}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-right num text-muted-foreground">
                      {fmt(s.inbound, 0)}
                    </TableCell>
                    <TableCell className="text-right num text-muted-foreground">
                      {fmt(s.min, 0)}/{fmt(s.max, 0)}
                    </TableCell>
                    <TableCell className="text-right num">
                      {fmt(s.avgDailySales, 1)}
                    </TableCell>
                    <TableCell
                      className={`text-right num font-semibold ${s.suggestedQty > 0 ? "" : "text-muted-foreground"}`}
                    >
                      {fmt(s.suggestedQty, 0)}
                    </TableCell>
                    <TableCell>
                      {s.belowMin ? (
                        <Badge variant="warning">ต่ำกว่า min</Badge>
                      ) : (
                        <Badge variant="muted">ปกติ</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {sug.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={canWrite ? 8 : 7}
                      className="text-center text-muted-foreground py-8"
                    >
                      ยังไม่มีกฎเติมสต๊อกของสาขานี้ — ตั้งกฎ min/max ก่อน
                    </TableCell>
                  </TableRow>
                )}
                {sug.length > 0 && sSug.rows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={canWrite ? 8 : 7}
                      className="text-center text-muted-foreground py-8"
                    >
                      ไม่พบข้อมูลที่ตรงกับคำว่า “{sSug.q}”
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Pager
              page={pgSug.page}
              pages={pgSug.pages}
              total={pgSug.total}
              onPage={pgSug.setPage}
            />
          </Card>
        </TabsContent>
        <TabsContent value="rules">
          <Card>
            <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
              <div className="text-sm font-semibold">กฎ min/max</div>
              {ruleRows.length > 0 && (
                <SearchInput
                  value={sRules.q}
                  onChange={sRules.setQ}
                  placeholder="ค้นหาสาขา/สินค้า…"
                  className="w-52"
                />
              )}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>สาขา</TableHead>
                  <TableHead>สินค้า</TableHead>
                  <TableHead className="text-right">min</TableHead>
                  <TableHead className="text-right">max</TableHead>
                  <TableHead>สถานะ</TableHead>
                  {canWrite && <TableHead className="text-right" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pgRules.slice.map((r: any) => (
                  <TableRow key={r.id}>
                    <TableCell className="text-muted-foreground">
                      {r.outlet}
                    </TableCell>
                    <TableCell className="font-medium">{r.name}</TableCell>
                    <TableCell className="text-right num">
                      {fmt(r.minQty, 0)}
                    </TableCell>
                    <TableCell className="text-right num">
                      {fmt(r.maxQty, 0)}
                    </TableCell>
                    <TableCell>
                      {r.active ? (
                        <Badge variant="success">ใช้งาน</Badge>
                      ) : (
                        <Badge variant="muted">ปิด</Badge>
                      )}
                    </TableCell>
                    {canWrite && (
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            const ok = await confirm({
                              title: "ลบกฎ min/max นี้?",
                              description: "ระบบจะไม่คำนวณแนะนำเติมสต๊อกให้สินค้านี้อีก",
                              confirmText: "ลบกฎ",
                              destructive: true,
                            });
                            if (ok) delRule.mutate(r.id);
                          }}
                        >
                          ลบ
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
                {ruleRows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={canWrite ? 6 : 5}
                      className="text-center text-muted-foreground py-8"
                    >
                      ยังไม่มีกฎ
                    </TableCell>
                  </TableRow>
                )}
                {ruleRows.length > 0 && sRules.rows.length === 0 && (
                  <TableRow>
                    <TableCell
                      colSpan={canWrite ? 6 : 5}
                      className="text-center text-muted-foreground py-8"
                    >
                      ไม่พบข้อมูลที่ตรงกับคำว่า “{sRules.q}”
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Pager
              page={pgRules.page}
              pages={pgRules.pages}
              total={pgRules.total}
              onPage={pgRules.setPage}
            />
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={ruleOpen} onOpenChange={setRuleOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>ตั้งกฎเติมสต๊อก (min/max)</DialogTitle>
            <DialogDescription>
              คงเหลือ + ของกำลังมา ต่ำกว่า min = ควรขอเติม · จำนวนแนะนำ = max −
              คงเหลือ − กำลังมา
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium">สินค้า</label>
              <Select
                value={ruleForm.productId}
                onValueChange={(v) =>
                  setRuleForm({ ...ruleForm, productId: v })
                }
              >
                <SelectTrigger className="mt-1">
                  <SelectValue placeholder="เลือกสินค้า" />
                </SelectTrigger>
                <SelectContent>
                  {((products ?? []) as any[]).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-sm font-medium">min (จุดเตือน)</label>
                <Input
                  type="number"
                  className="mt-1"
                  value={ruleForm.minQty}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, minQty: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="text-sm font-medium">max (ระดับเป้าหมาย)</label>
                <Input
                  type="number"
                  className="mt-1"
                  value={ruleForm.maxQty}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, maxQty: e.target.value })
                  }
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRuleOpen(false)}>
              ยกเลิก
            </Button>
            <Button
              onClick={() => saveRule.mutate()}
              disabled={
                saveRule.isPending ||
                !ruleForm.productId ||
                !(Number(ruleForm.maxQty) > Number(ruleForm.minQty))
              }
            >
              บันทึกกฎ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
