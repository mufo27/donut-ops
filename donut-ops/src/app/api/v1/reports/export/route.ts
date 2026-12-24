import { financialRows, thaiStart, thaiDate } from "@/lib/finance";
import { financeColumns } from "@/lib/financeColumns";
import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { handler, requirePerm, num } from "@/lib/api";
import { resolveScopeFilter } from "@/lib/scope";
import { z } from "zod";

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("report.export");
  const body = z
    .object({
      outletId: z.string().nullish(),
      region: z.string().nullish(),
      orderType: z.enum(["RETAIL", "WHOLESALE"]).optional(),
      from: z.string().nullish(),
      to: z.string().nullish(),
    })
    .parse(await req.json().catch(() => null));
  const from = body.from ? new Date(body.from) : thaiStart();
  const to = body.to ? new Date(body.to) : new Date();
  // กรองตามสิทธิ์ผู้ใช้ — เดิม export ได้ข้อมูลทั้งเครือข่ายแม้ scope แค่โซน/ร้านเดียว
  const region = body.region || undefined;
  const financial = await financialRows(
    user,
    body.outletId || undefined,
    from,
    to,
    region,
    body.orderType,
  );
  const filter = await resolveScopeFilter(
    user,
    body.outletId || undefined,
    region,
  );
  const wb = new ExcelJS.Workbook();
  wb.creator = "BranchFlow";
  const ws = wb.addWorksheet("สรุป");
  ws.columns = [
    { header: "รายการ", key: "k", width: 26 },
    { header: "ค่า", key: "v", width: 18 },
  ];
  const sum = (key: "paidOrders" | "revenue" | "cost" | "waste") =>
    financial.reduce((total, row) => total + num(row[key]), 0);
  const revenue = sum("revenue"),
    cogsTotal = sum("cost"),
    wasteValue = sum("waste");
  [
    ["ช่วงเวลา", `${thaiDate(from)} - ${thaiDate(to)}`],
    ["ช่องทางขาย", body.orderType ?? "ทั้งหมด"],
    ["เขต", region ?? "ทั้งหมด"],
    ["จำนวนออเดอร์", sum("paidOrders")],
    ["ยอดขายรวม", +revenue.toFixed(2)],
    ["COGS", +cogsTotal.toFixed(2)],
    ["กำไรขั้นต้น", +(revenue - cogsTotal).toFixed(2)],
    ["มูลค่าของเสีย", +wasteValue.toFixed(2)],
  ].forEach((r) => ws.addRow({ k: r[0], v: r[1] }));

  const ws2 = wb.addWorksheet("เครือข่ายสาขา");
  ws2.columns = [
    { header: "สาขา", key: "name", width: 24 },
    { header: "ประเภท", key: "type" },
    { header: "ยอดขาย", key: "rev" },
    { header: "Waste฿", key: "waste" },
    { header: "สถานะปัจจุบัน", key: "status", width: 18 },
  ];
  for (const row of financial) {
    ws2.addRow({
      name: row.name,
      type: row.type,
      rev: row.revenue,
      waste: row.waste,
      status: row.active ? "เปิด" : "ปิด",
    });
  }
  // ชีทล็อตใกล้หมดอายุ (ภายใน 5 วัน) — มูลค่าตามต้นทุน lot จริง
  const ws3 = wb.addWorksheet("ล็อตใกล้หมดอายุ");
  ws3.columns = [
    { header: "สาขา", key: "outlet", width: 24 },
    { header: "สินค้า", key: "name", width: 26 },
    { header: "เลขล็อต", key: "lot", width: 16 },
    { header: "หมดอายุ", key: "exp", width: 12 },
    { header: "คงเหลือ", key: "qty", width: 10 },
    { header: "ทุน/หน่วย", key: "cost", width: 12 },
    { header: "มูลค่า", key: "value", width: 12 },
  ];
  const expLots = await prisma.stockLot.findMany({
    where: {
      qty: { gt: 0 },
      expiryDate: { gt: new Date(), lte: new Date(Date.now() + 5 * 86400000) },
      ...filter,
    },
    include: {
      product: { select: { name: true } },
      outlet: { select: { name: true } },
    },
    orderBy: { expiryDate: "asc" },
  });
  for (const l of expLots) {
    ws3.addRow({
      outlet: l.outlet.name,
      name: l.product.name,
      lot: l.lotCode,
      exp: thaiDate(l.expiryDate),
      qty: num(l.qty),
      cost: num(l.unitCost),
      value: +(num(l.qty) * num(l.unitCost)).toFixed(2),
    });
  }
  const finance = wb.addWorksheet("กระทบยอด");
  finance.columns = Object.entries(financeColumns).map(([key, header]) => ({
    key,
    header,
    width: 22,
  }));
  finance.addRows(financial);
  const buf = await wb.xlsx.writeBuffer();
  return new NextResponse(buf as any, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="branchflow-report-${Date.now()}.xlsx"`,
    },
  });
});

// Vercel: route นี้ aggregate ข้อมูลหลายพันแถว ให้มีเวลาสูงสุด 60 วินาที
export const maxDuration = 60;
