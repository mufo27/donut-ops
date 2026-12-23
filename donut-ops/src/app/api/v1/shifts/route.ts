import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, requirePerm, ok, ApiError } from "@/lib/api";
import { assertScope } from "@/lib/scope";
import { lockShift, shiftDetails, summarizeShift } from "@/lib/shift";
import { audit } from "@/lib/audit";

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
  const outletId = z
    .string()
    .min(1)
    .parse(new URL(req.url).searchParams.get("outletId"));
  assertScope(user, outletId);
  const canApprove = manager(user.roleName);
  const [active, history] = await Promise.all([
    prisma.cashShift.findUnique({
      where: { openKey: outletId + ":" + user.id },
      include: shiftDetails,
    }),
    prisma.cashShift.findMany({
      where: {
        outletId,
        closedAt: { not: null },
        ...(canApprove || user.roleName === "ACCOUNTANT"
          ? {}
          : { cashierId: user.id }),
      },
      orderBy: { closedAt: "desc" },
      take: 20,
      include: shiftDetails,
    }),
  ]);
  const names = await prisma.user.findMany({
    where: { id: { in: history.map((s) => s.cashierId) } },
    select: { id: true, name: true },
  });
  return ok({
    active: active ? summarizeShift(active) : null,
    history: history.map((s) => ({
      ...summarizeShift(s),
      cashier: names.find((n) => n.id === s.cashierId)?.name,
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
    return tx.cashShift.update({
      where: { id: shift.id },
      data: {
        openKey: null,
        closedAt: new Date(),
        counted: input.amount,
        expected: summarizeShift(shift).expected,
      },
    });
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
  return ok({ id: result.id });
});
