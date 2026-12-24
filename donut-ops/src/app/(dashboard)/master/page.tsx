"use client";
import { queryFailure } from "@/components/QueryStatus";
import { PageHeader } from "@/components/PageHeader";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import CrudTable from "@/components/CrudTable";
import ImportPanel from "@/components/ImportPanel";
import SupplierPrices from "@/components/SupplierPrices";
import { api } from "@/lib/client";
import { bath } from "@/lib/utils";

export default function MasterPage() {
  const { data: session } = useSession();
  const perms = session?.user.permissions ?? [];
  const canWrite = perms.includes("master.write");
  const canDelete = perms.includes("master.delete");
  const canFranchiseWrite = perms.includes("franchise.write");
  const canFranchise = perms.includes("franchise.read");
  const unitsQueryState = useQuery({
    queryKey: ["units"],
    queryFn: () => api("/units"),
  });
  const { data: units } = unitsQueryState;
  const catsQueryState = useQuery({
    queryKey: ["categories"],
    queryFn: () => api("/categories"),
  });
  const { data: cats } = catsQueryState;
  const franchisesQueryState = useQuery({
    queryKey: ["franchisees"],
    enabled: canFranchise,
    queryFn: () => api("/franchisees"),
  });
  const { data: franchises } = franchisesQueryState;
  const hubsQueryState = useQuery({
    queryKey: ["hubs"],
    queryFn: () => api("/outlets/hubs"),
  });
  const { data: hubs } = hubsQueryState;
  const catOpts = (cats ?? []).map((c: any) => ({
    value: c.id,
    label: c.name,
  }));
  const frOpts = (franchises ?? []).map((f: any) => ({
    value: f.id,
    label: f.name,
  }));
  const hubOpts = (hubs ?? []).map((h: any) => ({
    value: h.id,
    label: h.name,
  }));

  const failure = queryFailure([
    unitsQueryState,
    catsQueryState,
    franchisesQueryState,
    hubsQueryState,
  ]);
  if (failure) return failure;
  return (
    <div className="space-y-5">
      <div>
        <PageHeader />
        <p className="text-sm text-muted-foreground mt-1">
          เครือข่าย · สินค้า · ซัพพลายเออร์/ราคาซื้อ · โปรโมชั่น · Import
        </p>
      </div>
      <Tabs defaultValue={canFranchise ? "outlets" : "products"}>
        <TabsList className="flex-wrap h-auto">
          {canFranchise && (
            <>
              <TabsTrigger value="outlets">สาขา</TabsTrigger>
              <TabsTrigger value="franchisees">แฟรนไชส์ซี</TabsTrigger>
            </>
          )}
          <TabsTrigger value="units">หน่วย</TabsTrigger>
          <TabsTrigger value="categories">หมวดหมู่</TabsTrigger>
          <TabsTrigger value="suppliers">ซัพพลายเออร์</TabsTrigger>
          <TabsTrigger value="supplierPrices">ราคาซื้อ</TabsTrigger>
          <TabsTrigger value="products">สินค้า</TabsTrigger>
          <TabsTrigger value="promotions">โปรโมชั่น</TabsTrigger>
          {canWrite && <TabsTrigger value="import">นำเข้า</TabsTrigger>}
        </TabsList>
        {canFranchise && (
          <>
            <TabsContent value="outlets">
              <CrudTable
                apiBase="outlets"
                title="สาขา / ศูนย์กระจายสินค้า"
                canWrite={canFranchiseWrite}
                canDelete={canFranchiseWrite}
                columns={[
                  { header: "โค้ด", cell: (r) => r.code },
                  { header: "ชื่อ", cell: (r) => r.name },
                  {
                    header: "ประเภท",
                    cell: (r) => <Badge variant="muted">{r.type}</Badge>,
                  },
                  { header: "จังหวัด", cell: (r) => r.province ?? "—" },
                  { header: "สังกัด DC", cell: (r) => r.hub?.name ?? "—" },
                  {
                    header: "แฟรนไชส์ซี",
                    cell: (r) => r.franchisee?.name ?? "บริษัท",
                  },
                ]}
                fields={[
                  { name: "code", label: "โค้ด", required: true },
                  { name: "name", label: "ชื่อ", required: true },
                  {
                    name: "type",
                    label: "ประเภท",
                    type: "select",
                    options: [
                      { value: "KIOSK", label: "คีออส" },
                      { value: "SHOP", label: "ร้าน" },
                      { value: "EXTRA", label: "EXTRA" },
                      {
                        value: "DISTRIBUTION_CENTER",
                        label: "ศูนย์กระจายสินค้า (DC)",
                      },
                    ],
                    required: true,
                  },
                  { name: "province", label: "จังหวัด" },
                  {
                    name: "hubId",
                    label: "สังกัด DC",
                    type: "select",
                    options: hubOpts,
                  },
                  {
                    name: "franchiseeId",
                    label: "แฟรนไชส์ซี",
                    type: "select",
                    options: frOpts,
                  },
                ]}
              />
            </TabsContent>
            <TabsContent value="franchisees">
              <CrudTable
                apiBase="franchisees"
                title="แฟรนไชส์ซี"
                canWrite={canFranchiseWrite}
                canDelete={canFranchiseWrite}
                columns={[
                  { header: "ชื่อ", cell: (r) => r.name },
                  { header: "จังหวัด", cell: (r) => r.province ?? "—" },
                  { header: "โทร", cell: (r) => r.phone ?? "—" },
                  { header: "จำนวนสาขา", cell: (r) => r.outlets?.length ?? 0 },
                  { header: "ค่าสิทธิ์", cell: (r) => r.royaltyPct + "%" },
                  {
                    header: "วงเงิน (บาท)",
                    cell: (r) => Number(r.creditLimit).toLocaleString("th-TH"),
                  },
                  {
                    header: "สิ้นสุดสัญญา",
                    cell: (r) => r.contractEnd?.slice(0, 10) ?? "—",
                  },
                ]}
                fields={[
                  { name: "name", label: "ชื่อ", required: true },
                  { name: "contact", label: "ผู้ติดต่อ" },
                  { name: "phone", label: "เบอร์โทร" },
                  { name: "email", label: "อีเมล" },
                  { name: "province", label: "จังหวัด" },
                  {
                    name: "royaltyPct",
                    label: "ค่าสิทธิ์ (% ของยอดขายสุทธิ)",
                    type: "number",
                  },
                  {
                    name: "creditLimit",
                    label: "วงเงินเครดิต (บาท)",
                    type: "number",
                  },
                  { name: "contractEnd", label: "วันสิ้นสุดสัญญา", type: "date" },
                ]}
              />
            </TabsContent>
          </>
        )}
        <TabsContent value="units">
          <CrudTable
            apiBase="units"
            title="หน่วยนับ"
            canWrite={canWrite}
            canDelete={canDelete}
            columns={[{ header: "ชื่อหน่วย", cell: (r) => r.name }]}
            fields={[{ name: "name", label: "ชื่อหน่วย", required: true }]}
          />
        </TabsContent>
        <TabsContent value="categories">
          <CrudTable
            apiBase="categories"
            title="หมวดหมู่"
            canWrite={canWrite}
            canDelete={canDelete}
            columns={[{ header: "หมวดหมู่", cell: (r) => r.name }]}
            fields={[{ name: "name", label: "ชื่อหมวด", required: true }]}
          />
        </TabsContent>
        <TabsContent value="suppliers">
          <CrudTable
            apiBase="suppliers"
            title="ซัพพลายเออร์"
            canWrite={canWrite}
            canDelete={canDelete}
            columns={[
              { header: "ชื่อ", cell: (r) => r.name },
              { header: "โทร", cell: (r) => r.phone ?? "—" },
              { header: "Lead (วัน)", cell: (r) => r.leadDays },
            ]}
            fields={[
              { name: "name", label: "ชื่อ", required: true },
              { name: "contact", label: "ผู้ติดต่อ" },
              { name: "phone", label: "เบอร์โทร" },
              { name: "email", label: "อีเมล" },
              { name: "leadDays", label: "ระยะส่ง (วัน)", type: "number" },
            ]}
          />
        </TabsContent>
        <TabsContent value="supplierPrices">
          <SupplierPrices
            canWrite={canWrite}
            canRead={perms.includes("cost.read")}
          />
        </TabsContent>
        <TabsContent value="products">
          <CrudTable
            apiBase="products"
            title="สินค้า"
            canWrite={canWrite}
            canDelete={canDelete}
            columns={[
              { header: "SKU", cell: (r) => r.sku },
              { header: "Barcode", cell: (r) => r.barcode ?? "—" },
              { header: "ชื่อ", cell: (r) => r.name },
              { header: "หมวด", cell: (r) => r.category?.name },
              { header: "ทุน", cell: (r) => bath(Number(r.costPrice ?? 0)) },
              { header: "ปลีก", cell: (r) => bath(Number(r.retailPrice)) },
              { header: "ส่ง", cell: (r) => bath(Number(r.wholesalePrice)) },
              { header: "แพ็ค", cell: (r) => r.packSize ?? 1 },
              { header: "อายุ (วัน)", cell: (r) => r.shelfLifeDays ?? 30 },
            ]}
            fields={[
              { name: "sku", label: "SKU", required: true },
              { name: "barcode", label: "Barcode" },
              { name: "name", label: "ชื่อ", required: true },
              {
                name: "categoryId",
                label: "หมวดหมู่",
                type: "select",
                options: catOpts,
                required: true,
              },
              { name: "costPrice", label: "ราคาทุน", type: "number" },
              {
                name: "retailPrice",
                label: "ราคาปลีก",
                type: "number",
                required: true,
              },
              {
                name: "wholesalePrice",
                label: "ราคาส่ง",
                type: "number",
                required: true,
              },
              { name: "packSize", label: "ชิ้น/แพ็ค", type: "number" },
              { name: "shelfLifeDays", label: "อายุเก็บ (วัน)", type: "number" },
            ]}
          />
        </TabsContent>
        <TabsContent value="promotions">
          <CrudTable
            apiBase="promotions"
            title="โปรโมชั่น"
            canWrite={canWrite}
            canDelete={canDelete}
            columns={[
              { header: "ชื่อ", cell: (r) => r.name },
              {
                header: "ประเภท",
                cell: (r) => <Badge variant="muted">{r.type}</Badge>,
              },
              { header: "ขอบเขต", cell: (r) => r.scope },
              {
                header: "เงื่อนไข",
                cell: (r) =>
                  r.type === "BUY_X_GET_Y"
                    ? `ซื้อ ${r.buyQty} แถม ${r.getQty}`
                    : r.type === "PERCENT_OFF"
                      ? `ลด ${r.percent}%`
                      : `set ${r.bundlePrice}`,
              },
              {
                header: "สถานะ",
                cell: (r) =>
                  r.active ? (
                    <Badge variant="success">ใช้งาน</Badge>
                  ) : (
                    <Badge variant="muted">ปิด</Badge>
                  ),
              },
            ]}
            fields={[
              { name: "name", label: "ชื่อ", required: true },
              {
                name: "type",
                label: "ประเภท",
                type: "select",
                options: [
                  { value: "BUY_X_GET_Y", label: "ซื้อ X แถม Y" },
                  { value: "PERCENT_OFF", label: "ส่วนลด %" },
                  { value: "SET_PRICE", label: "ราคาเซต" },
                ],
                required: true,
              },
              {
                name: "scope",
                label: "ขอบเขต",
                type: "select",
                options: [
                  { value: "ALL", label: "ทุกสินค้า" },
                  { value: "CATEGORY", label: "ตามหมวด" },
                  { value: "PRODUCT", label: "รายสินค้า" },
                ],
              },
              { name: "scopeId", label: "หมวด/สินค้า (id)" },
              { name: "buyQty", label: "ซื้อ (X)", type: "number" },
              { name: "getQty", label: "แถม (Y)", type: "number" },
              { name: "percent", label: "ลด %", type: "number" },
              { name: "bundlePrice", label: "ราคาเซต", type: "number" },
            ]}
          />
        </TabsContent>
        <TabsContent value="import">{canWrite && <ImportPanel />}</TabsContent>
      </Tabs>
    </div>
  );
}
