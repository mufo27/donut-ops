import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { outletFilter, assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("replenishment.read");
  const url = new URL(req.url);
  const filter = outletFilter(
    user,
    url.searchParams.get("outletId") || undefined,
  );
  const rows = await prisma.replenishmentRule.findMany({
    where: filter,
    include: {
      product: { select: { name: true, sku: true } },
      outlet: { select: { name: true } },
    },
    orderBy: { updatedAt: "desc" },
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      outletId: r.outletId,
      outlet: r.outlet?.name,
      productId: r.productId,
      name: r.product?.name,
      sku: r.product?.sku,
      minQty: num(r.minQty),
      maxQty: num(r.maxQty),
      active: r.active,
      updatedAt: r.updatedAt.toISOString(),
    })),
  );
});

const schema = z.object({
  outletId: z.string(),
  productId: z.string(),
  minQty: z.coerce.number().min(0),
  maxQty: z.coerce.number().positive(),
  active: z.boolean().default(true),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("replenishment.write");
  const body = schema.parse(await req.json());
  assertScope(user, body.outletId);
  if (body.maxQty <= body.minQty)
    throw new ApiError("VALIDATION", "max ต้องมากกว่า min", 422);
  const rule = await prisma.replenishmentRule.create({
    data: { ...body, createdBy: user.id },
  });
  await audit({
    userId: user.id,
    action: "CREATE",
    entity: "replenishmentRule",
    entityId: rule.id,
  });
  return ok(rule, 201);
});
