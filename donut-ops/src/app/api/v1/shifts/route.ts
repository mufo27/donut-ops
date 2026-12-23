import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, requirePerm, ok, ApiError } from "@/lib/api";
import { assertScope, resolveScopeFilter } from "@/lib/scope";
import { lockShift, shiftDetails, summarizeShift } from "@/lib/shift";
import { audit } from "@/lib/audit";
import { notifyShiftClosed } from "@/lib/notify";

const manager = (role: string) => ["HQ_ADMIN", "STORE_MANAGER"].includes(role);
const money = z.number().finite().min(0).max(999999999).multipleOf(0.01);
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), amount: money }),
  z.object({ action: z.literal("close"), id: z.string(), amount: money }),
  z.object({
    action: z.literal("entry"),
    id: z.string(),
    amount: money.positive(),
    direction: z.enum(["in", "out"]),
    note: z.string().trim().min(1).max(200),
  }),
  z.object({ action: z.literal("approve"), id: z.string() }),
]);

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("shift.read");
  const params = new URL(req.url).searchParams;
  const rawOutletId = params.get("outletId") || "";
  const region = params.get("region") || undefined;
  const isGlobalViewer = ["HQ_ADMIN", "ACCOUNTANT"].includes(user.roleName);
  if (!rawOutletId && !isGlobalViewer)
    throw new ApiError("VALIDATION", "กรุณาระบุสาขา", 400);
  const outletId = rawOutletId || undefined;
  if (outletId) assertScope(user, outletId);
  const regionFilter =
    !outletId && region
      ? await resolveScopeFilter(user, undefined, region)
      : {};
  const canApprove = manager(user.roleName);
  const [active, history] = await Promise.all([
    outletId
      ? prisma.cashShift.findUnique({
          where: { openKey: outletId + ":" + user.id },
          include: shiftDetails,
        })
      : Promise.resolve(null),
    prisma.cashShift.findMany({
      where: {
        ...(outletId ? { outletId } : regionFilter),
        closedAt: { not: null },
        ...(canApprove || user.roleName === "ACCOUNTANT"
          ? {}
          : { cashierId: user.id }),
      },
      orderBy: { closedAt: "desc" },
      take: 100,
      include: shiftDetails,
    }),
  ]);
  const userIds = Array.from(
    new Set(
      history
        .flatMap((s) => [s.cashierId, s.approvedBy])
        .filter((x): x is string => Boolean(x)),
    ),
  );
  const outletIds = Array.from(new Set(history.map((s) => s.outletId)));
  const [names, outlets] = await Promise.all([
    userIds.length
      ? prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
    outletIds.length
      ? prisma.outlet.findMany({
          where: { id: { in: outletIds } },
          select: { id: true, name: true },
        })
      : Promise.resolve([]),
  ]);
  const nameMap = new Map(names.map((n) => [n.id, n.name]));
  const outletMap = new Map(outlets.map((o) => [o.id, o.name]));
  return ok({
    active: active ? summarizeShift(active) : null,
    history: history.map((s) => ({
      ...summarizeShift(s),
      outlet: outletMap.get(s.outletId) ?? null,
      cashier: nameMap.get(s.cashierId) ?? null,
      approver: s.approvedBy ? (nameMap.get(s.approvedBy) ?? null) : null,
      canApprove: canApprove && s.cashierId !== user.id && !s.approvedAt,
    })),
  });
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("sales.write");
  const raw = await req.json();
  const outletId = z.string().min(1).parse(raw?.outletId);
  assertScope(user, outletId);
  const input = schema.parse(raw);
  const result = await prisma.$transaction(async (tx) => {
    if (input.action === "open") {
      await tx.outlet.findFirstOrThrow({
        where: { id: outletId, active: true },
      });
      return tx.cashShift.create({
        data: {
          outletId,
          cashierId: user.id,
          openKey: outletId + ":" + user.id,
          opening: input.amount,
        },
      });
    }
    if (input.action === "approve") {
      if (!manager(user.roleName))
        throw new ApiError("FORBIDDEN", "เฉพาะผู้จัดการ", 403);
      return tx.cashShift.update({
        where: {
          id: input.id,
          outletId,
          cashierId: { not: user.id },
          closedAt: { not: null },
          approvedAt: null,
        },
        data: { approvedBy: user.id, approvedAt: new Date() },
      });
    }
    await lockShift(tx, input.id);
    const shift = await tx.cashShift.findUniqueOrThrow({
      where: { id: input.id, outletId, cashierId: user.id },
      include: shiftDetails,
    });
    if (input.action === "entry") {
      await tx.cashEntry.create({
        data: {
          shiftId: shift.id,
          note: input.note,
          amount: input.direction === "in" ? input.amount : -input.amount,
        },
      });
      return { id: shift.id };
    }
    const expected = summarizeShift(shift).expected;
    const closed = await tx.cashShift.update({
      where: { id: shift.id },
      data: {
        openKey: null,
        closedAt: new Date(),
        counted: input.amount,
        expected,
      },
    });
    return {
      id: closed.id,
      expected,
      counted: input.amount,
      variance: +(input.amount - expected).toFixed(2),
    };
  });
  await audit({
    userId: user.id,
    action: "SHIFT_" + input.action.toUpperCase(),
    entity: "cashShift",
    entityId: result.id,
    meta: {
      outletId,
      reason: input.action === "entry" ? input.note : undefined,
    },
  });
  if (
    input.action === "close" &&
    "variance" in result &&
    typeof result.expected === "number" &&
    typeof result.counted === "number" &&
    typeof result.variance === "number"
  ) {
    const outlet = await prisma.outlet.findUnique({
      where: { id: outletId },
      select: { name: true },
    });
    await notifyShiftClosed({
      id: result.id,
      outletId,
      outletName: outlet?.name,
      cashierName: user.name,
      expected: result.expected,
      counted: result.counted,
      variance: result.variance,
    });
  }
  return ok({ id: result.id });
});
