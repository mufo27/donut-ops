import { handler, ok, requireAuth } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { outletFilter } from "@/lib/scope";
import { mayApprovePurchase } from "@/lib/purchase";
import { summarizeShift, shiftDetails } from "@/lib/shift";

export const GET = handler(async (req: Request) => {
  const u = await requireAuth(),
    can = (p: string) => u.permissions.includes(p);
  const outlet = new URL(req.url).searchParams.get("outletId") || undefined;
  const filter = outletFilter(u, outlet);
  const ids = outlet ? [outlet] : u.scopeOutlets;
  const [orders, requests, shifts, deliveries] = await Promise.all([
    can("purchase.read")
      ? prisma.purchaseOrder.findMany({
          where: filter,
          include: { outlet: true, creator: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
        })
      : [],
    can("stockrequest.review")
      ? prisma.stockRequest.findMany({
          where: ids ? { hubId: { in: ids } } : {},
          include: {
            creator: { select: { name: true } },
            outlet: { select: { name: true } },
            items: { select: { qty: true } },
          },
          orderBy: { createdAt: "desc" },
        })
      : [],
    can("shift.read") && u.roleName !== "CASHIER"
      ? prisma.cashShift.findMany({
          where: { ...filter, closedAt: { not: null } },
          include: shiftDetails,
          orderBy: { closedAt: "desc" },
        })
      : [],
    can("dispatch.read")
      ? prisma.dispatchOrder.findMany({
          where: {
            status: "DISPATCHED",
            ...(ids
              ? {
                  OR: [{ fromHubId: { in: ids } }, { toOutletId: { in: ids } }],
                }
              : {}),
          },
          include: {
            toOutlet: { select: { name: true } },
            creator: { select: { name: true } },
          },
        })
      : [],
  ]);
  const people = await prisma.user.findMany({
    where: {
      id: {
        in: [
          ...new Set(
            [
              ...shifts.flatMap((s) => [s.cashierId, s.approvedBy]),
              ...orders.map((o) => o.approvedBy),
              ...requests.map((r) => r.handledBy),
            ].filter((id): id is string => !!id),
          ),
        ],
      },
    },
    select: { id: true, name: true },
  });
  const names = new Map(people.map((p) => [p.id, p.name]));
  const rows = [];
  for (const po of orders) {
    const approve = mayApprovePurchase(u, po);
    if (!approve && po.status === "DRAFT") continue;
    const base = {
      id: po.id,
      code: po.code,
      owner: po.creator.name,
      place: po.outlet.name,
      impact: "ยอดซื้อ " + po.totalCost + " บาท",
      date: po.createdAt,
      actor: names.get(po.approvedBy ?? ""),
    };
    if (approve) rows.push({ ...base, group: "pending", kind: "po" });
    if (po.status === "APPROVED")
      rows.push({ ...base, group: "receiving", kind: "po" });
    if (po.approvedBy)
      rows.push({ ...base, group: "history", kind: "po", result: "อนุมัติแล้ว" });
  }
  for (const r of requests)
    rows.push({
      id: r.id,
      kind: "sr",
      group: r.status === "PENDING" ? "pending" : "history",
      owner: r.creator?.name ?? "ระบบ",
      actor: names.get(r.handledBy ?? ""),
      code: r.code,
      place: r.outlet.name,
      impact: "ขอ " + r.items.reduce((s, i) => s + Number(i.qty), 0) + " ชิ้น",
      date: r.handledAt ?? r.createdAt,
      result:
        r.status === "CONVERTED"
          ? "แปลงเป็นใบจัดส่ง"
          : r.status === "REJECTED"
            ? "ปฏิเสธ"
            : "ยกเลิก",
    });
  for (const s of shifts) {
    const summary = summarizeShift(s);
    const canApprove =
      can("sales.write") && s.cashierId !== u.id && !s.approvedAt;
    const row = {
      id: s.id,
      outletId: s.outletId,
      kind: "shift",
      code: "กะ " + s.id.slice(-6),
      owner: names.get(s.cashierId),
      impact:
        "คาดไว้ " +
        summary.expected +
        " บาท · ผลต่าง " +
        summary.variance +
        " บาท",
      date: s.approvedAt ?? s.closedAt,
      actor: names.get(s.approvedBy ?? ""),
      result: s.approvedAt ? "อนุมัติแล้ว" : "รอตรวจสอบ",
    };
    if (canApprove) rows.push({ ...row, group: "pending" });
    rows.push({ ...row, group: s.approvedAt ? "history" : "cash" });
  }
  for (const d of deliveries)
    rows.push({
      id: d.id,
      group: "transit",
      kind: "do",
      owner: d.creator.name,
      place: d.toOutlet.name,
      impact: "อยู่ระหว่างจัดส่ง",
      code: d.code,
      date: d.dispatchedAt,
    });
  return ok(
    rows.sort((a, b) => (b.date?.getTime() ?? 0) - (a.date?.getTime() ?? 0)),
  );
});
