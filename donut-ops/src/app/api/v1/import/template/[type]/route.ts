import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { ApiError, handler, requirePerm } from "@/lib/api";

const HEADERS: Record<string, string[]> = {
  products: [
    "sku",
    "barcode",
    "name",
    "category",
    "costPrice",
    "retailPrice",
    "wholesalePrice",
    "packSize",
    "shelfLifeDays",
  ],
};

export const GET = handler(async (req: Request) => {
  await requirePerm("master.write");
  const url = new URL(req.url);
  const type = (url.pathname.split("/").pop() ?? "products").toLowerCase();
  const cols = HEADERS[type] ?? HEADERS.products;
  if (type !== "products")
    throw new ApiError("VALIDATION", "ไม่มีแบบฟอร์มประเภทนี้", 400);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("import");
  ws.addRow(cols);
  ws.addRow([
    "X001",
    "8851234567890",
    "โดนัทช็อกโกแลต",
    "โดนัท",
    6,
    12,
    10,
    10,
    3,
  ]);
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as any, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="branchflow-${type}-template.xlsx"`,
    },
  });
});
