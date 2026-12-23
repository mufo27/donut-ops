import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { consumeLot } from "@/lib/stock";
import { consumeFefo, allocationCost } from "@/lib/fefo";
import { assertScope, resolveScopeFilter } from "@/lib/scope";
import { audit } from "@/lib/audit";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("waste.read");
  const url = new URL(req.url);
  const filter = await resolveScopeFilter(
    user,
    url.searchParams.get("outletId") || undefined,
    url.searchParams.get("region") || undefined,
  );
  const rows = await prisma.wasteLog.findMany({
    where: filter,
    include: {
      product: true,
      lot: { select: { lotCode: true } },
      outlet: { select: { name: true } },
      user: { select: { name: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 300,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      outletId: r.outletId,
      outlet: r.outlet?.name,
      name: r.product?.name,
      lotCode: r.lot?.lotCode ?? null,
      qty: num(r.qty),
      cost: user.permissions.includes("finance.read") ? num(r.cost) : undefined,
      reason: r.reason,
      recordedBy: r.user?.name ?? null,
    })),
  );
});

const schema = z.object({
  outletId: z.string(),
  productId: z.string(),
  lotId: z.string().optional(), // ไม่ระบุ = หักแบบ FEFO
  qty: z.coerce.number().positive(),
  reason: z.string().trim().min(1).max(500),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("waste.write");
  const body = schema.parse(await req.json());
  assertScope(user, body.outletId);
  let cost = 0;
  let lotId: string | null = body.lotId ?? null;
  const waste = await prisma.$transaction(async (tx) => {
    const mv = {
      type: "WASTE" as const,
      refType: "WASTE",
      userId: user.id,
      note: body.reason,
    };
    if (body.lotId) {
      const r = await consumeLot(
        tx,
        {
          outletId: body.outletId,
          productId: body.productId,
          lotId: body.lotId,
        },
        body.qty,
        mv,
      );
      cost = r.unitCost * body.qty;
    } else {
      const allocations = await consumeFefo(
        tx,
        { outletId: body.outletId, productId: body.productId },
        body.qty,
        mv,
      );
      cost = allocationCost(allocations);
      lotId = allocations.length === 1 ? allocations[0].lotId : null;
    }
    return tx.wasteLog.create({
      data: {
        outletId: body.outletId,
        productId: body.productId,
        lotId,
        qty: body.qty,
        cost,
        reason: body.reason,
        userId: user.id,
      },
    });
  });
  await audit({
    userId: user.id,
    action: "WASTE",
    entity: "wasteLog",
    entityId: waste.id,
    meta: body,
  });
  return ok(
    user.permissions.includes("finance.read")
      ? { cost: +cost.toFixed(2) }
      : { done: true },
    201,
  );
});
