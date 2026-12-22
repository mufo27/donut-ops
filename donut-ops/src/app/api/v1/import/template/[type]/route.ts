import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { handler, requirePerm } from "@/lib/api";

const HEADERS: Record<string, string[]> = {
  ingredients: ["name", "unit", "costPerUnit", "reorderQty", "shelfLifeDays"],
  products: ["sku", "name", "category", "retailPrice", "wholesalePrice"],
};

export const GET = handler(async (req: Request) => {
  await requirePerm("master.read");
  const url = new URL(req.url);
  const type = (url.pathname.split("/").pop() ?? "ingredients").toLowerCase();
  const cols = HEADERS[type] ?? HEADERS.ingredients;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("import");
  ws.addRow(cols);
  if (type === "ingredients") ws.addRow(["แป้งโฮลวีท", "kg", 35, 10, 180]);
  else ws.addRow(["X001", "โดนัทตัวอย่าง", "โดนัท", 12, 10]);
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as any, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="donutops-${type}-template.xlsx"`,
    },
  });
});
