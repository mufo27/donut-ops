"use client";
import { useState } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";
import CrudTable from "@/components/CrudTable";
import RecipeModal from "@/components/RecipeModal";
import ImportPanel from "@/components/ImportPanel";
import { api } from "@/lib/client";
import { bath } from "@/lib/utils";

export default function MasterPage() {
  const { data: session } = useSession();
  const perms = (session?.user as any)?.permissions ?? [];
  const canWrite =
    perms.includes("master.write") || perms.includes("franchise.write");
  const canFranchise = perms.includes("franchise.read");
  const [recipeFor, setRecipeFor] = useState<any>(null);
  const { data: units } = useQuery({
    queryKey: ["units"],
    queryFn: () => api("/units"),
  });
  const { data: cats } = useQuery({
    queryKey: ["categories"],
    queryFn: () => api("/categories"),
  });
  const { data: franchises } = useQuery({
    queryKey: ["franchisees"],
    queryFn: () => api("/franchisees"),
  });
  const unitOpts = (units ?? []).map((u: any) => ({
    value: u.id,
    label: u.name,
  }));
  const catOpts = (cats ?? []).map((c: any) => ({
    value: c.id,
    label: c.name,
  }));
  const frOpts = (franchises ?? []).map((f: any) => ({
    value: f.id,
    label: f.name,
  }));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">ข้อมูลหลัก</h1>
        <p className="text-sm text-muted-foreground mt-1">
          เครือข่าย · มาสเตอร์ · สูตร · โปรโมชั่น · Import
        </p>
      </div>
      <Tabs defaultValue={canFranchise ? "outlets" : "ingredients"}>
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
          <TabsTrigger value="ingredients">วัตถุดิบ</TabsTrigger>
          <TabsTrigger value="products">สินค้า</TabsTrigger>
          <TabsTrigger value="promotions">โปรโมชั่น</TabsTrigger>
          <TabsTrigger value="import">Import</TabsTrigger>
        </TabsList>
        {canFranchise && (
          <>
            <TabsContent value="outlets">
              <CrudTable
                apiBase="outlets"
                title="สาขา / ศูนย์ผลิต"
                canWrite={canWrite}
                columns={[
                  { header: "โค้ด", cell: (r) => r.code },
                  { header: "ชื่อ", cell: (r) => r.name },
                  {
                    header: "ประเภท",
                    cell: (r) => <Badge variant="muted">{r.type}</Badge>,
                  },
                  { header: "จังหวัด", cell: (r) => r.province ?? "—" },
                  { header: "สังกัด hub", cell: (r) => r.hub?.name ?? "—" },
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
                      { value: "PRODUCTION_HUB", label: "ศูนย์ผลิต" },
                    ],
                    required: true,
                  },
                  { name: "province", label: "จังหวัด" },
                  {
                    name: "hubId",
                    label: "สังกัด hub",
                    type: "select",
                    options: (franchises && []) as any,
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
                canWrite={canWrite}
                columns={[
                  { header: "ชื่อ", cell: (r) => r.name },
                  { header: "จังหวัด", cell: (r) => r.province ?? "—" },
                  { header: "โทร", cell: (r) => r.phone ?? "—" },
                  { header: "จำนวนสาขา", cell: (r) => r.outlets?.length ?? 0 },
                ]}
                fields={[
                  { name: "name", label: "ชื่อ", required: true },
                  { name: "contact", label: "ผู้ติดต่อ" },
                  { name: "phone", label: "เบอร์โทร" },
                  { name: "email", label: "อีเมล" },
                  { name: "province", label: "จังหวัด" },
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
            columns={[{ header: "ชื่อหน่วย", cell: (r) => r.name }]}
            fields={[{ name: "name", label: "ชื่อหน่วย", required: true }]}
          />
        </TabsContent>
        <TabsContent value="categories">
          <CrudTable
            apiBase="categories"
            title="หมวดหมู่"
            canWrite={canWrite}
            columns={[{ header: "หมวดหมู่", cell: (r) => r.name }]}
            fields={[{ name: "name", label: "ชื่อหมวด", required: true }]}
          />
        </TabsContent>
        <TabsContent value="suppliers">
          <CrudTable
            apiBase="suppliers"
            title="ซัพพลายเออร์"
            canWrite={canWrite}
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
        <TabsContent value="ingredients">
          <CrudTable
            apiBase="ingredients"
            title="วัตถุดิบ"
            canWrite={canWrite}
            columns={[
              { header: "ชื่อ", cell: (r) => r.name },
              { header: "หน่วย", cell: (r) => r.unit?.name },
              { header: "ต้นทุน/หน่วย", cell: (r) => bath(Number(r.costPerUnit)) },
              { header: "จุดสั่งซื้อ", cell: (r) => r.reorderQty },
              { header: "อายุ (วัน)", cell: (r) => r.shelfLifeDays },
            ]}
            fields={[
              { name: "name", label: "ชื่อ", required: true },
              {
                name: "unitId",
                label: "หน่วยนับ",
                type: "select",
                options: unitOpts,
                required: true,
              },
              {
                name: "costPerUnit",
                label: "ต้นทุน/หน่วย",
                type: "number",
                required: true,
              },
              { name: "reorderQty", label: "จุดสั่งซื้อ", type: "number" },
              { name: "shelfLifeDays", label: "อายุเก็บ (วัน)", type: "number" },
            ]}
          />
        </TabsContent>
        <TabsContent value="products">
          <CrudTable
            apiBase="products"
            title="สินค้า / เมนู"
            canWrite={canWrite}
            columns={[
              { header: "SKU", cell: (r) => r.sku },
              { header: "ชื่อ", cell: (r) => r.name },
              { header: "หมวด", cell: (r) => r.category?.name },
              { header: "ปลีก", cell: (r) => bath(Number(r.retailPrice)) },
              { header: "ส่ง", cell: (r) => bath(Number(r.wholesalePrice)) },
              {
                header: "สูตร",
                cell: (r) => (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setRecipeFor(r)}
                  >
                    ตั้งสูตร
                  </Button>
                ),
              },
            ]}
            fields={[
              { name: "sku", label: "SKU", required: true },
              { name: "name", label: "ชื่อ", required: true },
              {
                name: "categoryId",
                label: "หมวดหมู่",
                type: "select",
                options: catOpts,
                required: true,
              },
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
            ]}
          />
        </TabsContent>
        <TabsContent value="promotions">
          <CrudTable
            apiBase="promotions"
            title="โปรโมชั่น"
            canWrite={canWrite}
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
        <TabsContent value="import">
          <ImportPanel />
        </TabsContent>
      </Tabs>
      <RecipeModal
        product={recipeFor}
        onClose={() => setRecipeFor(null)}
        canWrite={perms.includes("recipe.write")}
      />
    </div>
  );
}
