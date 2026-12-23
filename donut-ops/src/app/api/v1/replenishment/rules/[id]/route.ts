import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";

const schema = z.object({
  minQty: z.coerce.number().min(0).optional(),
  maxQty: z.coerce.number().positive().optional(),
  active: z.boolean().optional(),
});

export const PUT = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("replenishment.write");
    const body = schema.parse(await req.json());
    const rule = await prisma.replenishmentRule.findUnique({
      where: { id: params.id },
    });
    if (!rule) throw new ApiError("NOT_FOUND", "ไม่พบกฎเติมสต๊อก", 404);
    assertScope(user, rule.outletId);
    const min = body.minQty ?? Number(rule.minQty);
    const max = body.maxQty ?? Number(rule.maxQty);
    if (max <= min) throw new ApiError("VALIDATION", "max ต้องมากกว่า min", 422);
    const updated = await prisma.replenishmentRule.update({
      where: { id: params.id },
      data: body,
    });
    await audit({
      userId: user.id,
      action: "UPDATE",
      entity: "replenishmentRule",
      entityId: rule.id,
    });
    return ok(updated);
  },
);

export const DELETE = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("replenishment.write");
    const rule = await prisma.replenishmentRule.findUnique({
      where: { id: params.id },
    });
    if (!rule) throw new ApiError("NOT_FOUND", "ไม่พบกฎเติมสต๊อก", 404);
    assertScope(user, rule.outletId);
    await prisma.replenishmentRule.delete({ where: { id: params.id } });
    await audit({
      userId: user.id,
      action: "DELETE",
      entity: "replenishmentRule",
      entityId: rule.id,
    });
    return ok({ deleted: true });
  },
);
