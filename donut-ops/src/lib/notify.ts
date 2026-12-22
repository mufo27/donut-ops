import { prisma } from "@/lib/prisma";
import { num } from "@/lib/api";
import { NotifType, Severity } from "@prisma/client";

export async function notify(opts: {
  userId?: string | null;
  outletId?: string | null;
  type: NotifType;
  severity?: Severity;
  title: string;
  body?: string;
  refType?: string;
  refId?: string;
}) {
  const existing = await prisma.notification.findFirst({
    where: {
      type: opts.type,
      refId: opts.refId ?? null,
      read: false,
      createdAt: { gte: new Date(Date.now() - 86400000) },
    },
  });
  if (existing) return existing;
  const created = await prisma.notification.create({
    data: {
      userId: opts.userId ?? null,
      outletId: opts.outletId ?? null,
      type: opts.type,
      severity: opts.severity ?? Severity.INFO,
      title: opts.title,
      body: opts.body,
      refType: opts.refType,
      refId: opts.refId,
    },
  });
  console.log(`[LINE-mock] ${created.severity}: ${created.title}`);
  return created;
}

export async function scanStockAlerts(withinDays = 3) {
  const stocks = await prisma.stock.findMany({
    where: { itemType: "INGREDIENT" },
    include: {
      ingredient: { include: { unit: true } },
      outlet: { select: { name: true } },
    },
  });
  const lim = Date.now() + withinDays * 86400000;
  let low = 0,
    exp = 0;
  for (const s of stocks) {
    if (!s.ingredient) continue;
    if (num(s.qty) > 0 && num(s.qty) <= num(s.ingredient.reorderQty)) {
      await notify({
        outletId: s.outletId,
        type: NotifType.LOW_STOCK,
        severity: Severity.WARN,
        title: `วัตถุดิบใกล้หมด: ${s.ingredient.name}`,
        body: `${s.outlet?.name ?? ""} คงเหลือ ${num(s.qty)} ${s.ingredient.unit?.name} (จุดสั่งซื้อ ${num(s.ingredient.reorderQty)})`,
        refType: "INGREDIENT",
        refId: s.ingredientId + ":" + s.outletId,
      });
      low++;
    }
    if (s.expiryDate && s.expiryDate.getTime() <= lim && num(s.qty) > 0) {
      await notify({
        outletId: s.outletId,
        type: NotifType.EXPIRING,
        severity: Severity.CRITICAL,
        title: `วัตถุดิบใกล้หมดอายุ: ${s.ingredient.name}`,
        body: `หมดอายุ ${s.expiryDate.toISOString().slice(0, 10)} คงเหลือ ${num(s.qty)}`,
        refType: "INGREDIENT",
        refId: "exp:" + s.ingredientId + ":" + s.outletId,
      });
      exp++;
    }
  }
  return { low, expiring: exp };
}
