import { financialRows, thaiStart } from "@/lib/finance";
import { financeColumns } from "@/lib/financeColumns";
import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/prisma";
import { handler, requirePerm, num } from "@/lib/api";
import { cogsMap, soldCost } from "@/lib/calc";
import { outletFilter } from "@/lib/scope";

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("report.export");
  const body = await req.json().catch(() => ({}));
  const from = body.from ? new Date(body.from) : thaiStart();
  const to = body.to ? new Date(body.to) : new Date();
  // กรองตามสิทธิ์ผู้ใช้ — เดิม export ได้ข้อมูลทั้งเครือข่ายแม้ scope แค่โซน/ร้านเดียว
  const filter = outletFilter(user, body.outletId || undefined);
  const wb = new ExcelJS.Workbook();
  wb.creator = "BranchFlow";
  const ws = wb.addWorksheet("สรุป");
  ws.columns = [
    { header: "รายการ", key: "k", width: 26 },
    { header: "ค่า", key: "v", width: 18 },
  ];
  const orders = await prisma.saleOrder.findMany({
    where: { status: "PAID", createdAt: { gte: from, lte: to }, ...filter },
    include: { items: true },
  });
  const cogs = await cogsMap();
  let revenue = 0,
    cogsTotal = 0;
  for (const o of orders) {
    revenue += num(o.total);
    for (const it of o.items) cogsTotal += soldCost(it, cogs);
  }
  const wastes = await prisma.wasteLog.findMany({
    where: { createdAt: { gte: from, lte: to }, ...filter },
  });
  const wasteValue = wastes.reduce((s, w) => s + num(w.cost), 0);
  [
    [
      "ช่วงเวลา",
      `${from.toISOString().slice(0, 10)} - ${to.toISOString().slice(0, 10)}`,
    ],
    ["จำนวนออเดอร์", orders.length],
    ["ยอดขายรวม", +revenue.toFixed(2)],
    ["COGS", +cogsTotal.toFixed(2)],
    ["กำไรขั้นต้น", +(revenue - cogsTotal).toFixed(2)],
    ["มูลค่าสินค้า", +wasteValue.toFixed(2)],
  ].forEach((r) => ws.addRow({ k: r[0], v: r[1] }));

  const ws2 = wb.addWorksheet("เครือข่ายสาขา");
  ws2.columns = [
    { header: "สาขา", key: "name", width: 24 },
    { header: "ประเภท", key: "type" },
    { header: "ยอดขาย", key: "rev" },
    { header: "Waste฿", key: "waste" },
  ];
  const outletWhere =
    typeof (filter as any).outletId === "string"
      ? { id: (filter as any).outletId }
      : (filter as any).outletId?.in
        ? { id: { in: (filter as any).outletId.in } }
        : {};
  const outlets = await prisma.outlet.findMany({ where: outletWhere });
  for (const o of outlets) {
    const rev = orders
      .filter((x) => x.outletId === o.id)
      .reduce((s, x) => s + num(x.total), 0);
    const wv = wastes
      .filter((x) => x.outletId === o.id)
      .reduce((s, x) => s + num(x.cost), 0);
    ws2.addRow({
      name: o.name,
      type: o.type,
      rev: +rev.toFixed(2),
      waste: +wv.toFixed(2),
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
      exp: l.expiryDate.toISOString().slice(0, 10),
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
  finance.addRows(
    await financialRows(user, body.outletId || undefined, from, to),
  );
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
