import { thaiDate } from "@/lib/finance";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { assertScope, resolveScopeFilter } from "@/lib/scope";
import { audit } from "@/lib/audit";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("expense.read");
  const url = new URL(req.url);
  const filter: Record<string, any> = await resolveScopeFilter(
    user,
    url.searchParams.get("outletId") || undefined,
    url.searchParams.get("region") || undefined,
  );
  const dates = z
    .object({
      from: z.string().date().optional(),
      to: z.string().date().optional(),
    })
    .refine((d) => !d.from || !d.to || d.from <= d.to, "ช่วงวันที่ไม่ถูกต้อง");
  const { from, to } = dates.parse(Object.fromEntries(url.searchParams));
  if (from || to) {
    filter.date = {};
    if (from) filter.date.gte = new Date(from + "T00:00:00+07:00");
    if (to) filter.date.lte = new Date(to + "T23:59:59.999+07:00");
  }
  const rows = await prisma.expense.findMany({
    where: filter,
    include: {
      outlet: { select: { name: true } },
      user: { select: { name: true } },
    },
    orderBy: { date: "desc" },
    take: 300,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      outletId: r.outletId,
      outlet: r.outlet?.name,
      category: r.category,
      amount: num(r.amount),
      note: r.note,
      date: thaiDate(r.date),
      recordedBy: r.user?.name ?? null,
    })),
  );
});

const schema = z.object({
  outletId: z.string(),
  category: z.string().min(1),
  amount: z.coerce.number().positive(),
  note: z.string().trim().min(1).max(500),
  date: z.string().date().optional(),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("expense.write");
  const body = schema.parse(await req.json());
  assertScope(user, body.outletId);
  const e = await prisma.expense.create({
    data: {
      outletId: body.outletId,
      category: body.category,
      amount: body.amount,
      note: body.note,
      date: body.date ? new Date(body.date + "T00:00:00+07:00") : new Date(),
      userId: user.id,
    },
  });
  await audit({
    userId: user.id,
    action: "CREATE",
    entity: "expense",
    entityId: e.id,
    meta: { outletId: e.outletId, reason: e.note },
  });
  return ok(e, 201);
});
