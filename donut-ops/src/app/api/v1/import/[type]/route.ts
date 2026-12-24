import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { handler, requirePerm, ApiError, ok } from "@/lib/api";
import { audit } from "@/lib/audit";
import { notifyImportIssue } from "@/lib/notify";

function rowsToObjs(ws: ExcelJS.Worksheet) {
  const header: string[] = [];
  ws.getRow(1).eachCell(
    (c, i) => (header[i - 1] = String(c.value ?? "").trim()),
  );
  const out: any[] = [];
  ws.eachRow((row, n) => {
    if (n === 1) return;
    const obj: any = {};
    let empty = true;
    row.eachCell((c, i) => {
      obj[header[i - 1]] = c.value;
      if (c.value !== null && c.value !== undefined && c.value !== "")
        empty = false;
    });
    if (!empty) out.push(obj);
  });
  return out;
}

export const POST = handler(async (req: Request) => {
  const url = new URL(req.url);
  const raw = url.pathname.split("/").pop()?.toUpperCase() ?? "";
  const type = raw === "PRODUCTS" ? "PRODUCT" : raw;
  const user = await requirePerm("master.write");
  if (type !== "PRODUCT")
    throw new ApiError("VALIDATION", "รองรับเฉพาะการนำเข้าสินค้า", 400);
  const form = await req.formData();
  const file = form.get("file") as File | null;
  if (!file || typeof file.arrayBuffer !== "function")
    throw new ApiError("VALIDATION", "ไม่พบไฟล์");
  const buf = Buffer.from(await file.arrayBuffer());
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as any);
  } catch {
    throw new ApiError("VALIDATION", "อ่านไฟล์ Excel ไม่ได้", 400);
  }
  const ws = wb.worksheets[0];
  if (!ws) throw new ApiError("VALIDATION", "ไฟล์ไม่มีชีท");
  const rows = rowsToObjs(ws);
  const errors: { row: number; message: string }[] = [];
  let okRows = 0;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowNo = i + 2;
    try {
      if (type === "PRODUCT") {
        if (!r.sku || !r.name) throw new Error("ต้องมี sku และ name");
        const dup = await prisma.product.findUnique({
          where: { sku: String(r.sku) },
        });
        if (dup) throw new Error(`SKU "${r.sku}" ซ้ำ`);
        if (r.barcode) {
          const dupBar = await prisma.product.findUnique({
            where: { barcode: String(r.barcode) },
          });
          if (dupBar) throw new Error(`barcode "${r.barcode}" ซ้ำ`);
        }
        let cat = await prisma.category.findUnique({
          where: { name: String(r.category ?? "ทั่วไป") },
        });
        if (!cat)
          cat = await prisma.category.create({
            data: { name: String(r.category ?? "ทั่วไป") },
          });
        const retail = Number(r.retailPrice ?? r.price ?? 0);
        await prisma.product.create({
          data: {
            sku: String(r.sku),
            barcode: r.barcode ? String(r.barcode) : null,
            name: String(r.name),
            categoryId: cat.id,
            costPrice: Number(r.costPrice ?? 0),
            retailPrice: retail,
            wholesalePrice: Number(r.wholesalePrice ?? retail * 0.85),
            packSize: Number(r.packSize ?? 1),
            shelfLifeDays: Number(r.shelfLifeDays ?? 30),
          },
        });
        okRows++;
      } else throw new ApiError("VALIDATION", "รองรับเฉพาะ PRODUCT");
    } catch (e: any) {
      errors.push({ row: rowNo, message: e.message });
    }
  }
  const status =
    errors.length === 0 ? "DONE" : okRows === 0 ? "FAILED" : "PARTIAL";
  const job = await prisma.importJob.create({
    data: {
      type: type as any,
      fileName: file.name,
      totalRows: rows.length,
      okRows,
      errorRows: errors.length,
      status,
      errors: errors as any,
      userId: user.id,
    },
  });
  await audit({
    userId: user.id,
    action: "IMPORT",
    entity: "importJob",
    entityId: job.id,
  });
  if (status === "FAILED" || status === "PARTIAL") {
    await notifyImportIssue({
      jobId: job.id,
      fileName: file.name,
      okRows,
      errorRows: errors.length,
      status,
    });
  }
  return ok(
    {
      jobId: job.id,
      totalRows: rows.length,
      okRows,
      errorRows: errors.length,
      status,
      errors: errors.slice(0, 20),
    },
    201,
  );
});
