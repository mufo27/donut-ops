import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num } from "@/lib/api";
import { audit } from "@/lib/audit";
import { outletFilter } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("purchase.read");
  const url = new URL(req.url);
  const status = url.searchParams.get("status") || undefined;
  const filter = outletFilter(
    user,
    url.searchParams.get("outletId") || undefined,
  );
  const rows = await prisma.purchaseOrder.findMany({
    where: { ...(status ? { status: status as any } : {}), ...filter },
    include: {
      supplier: true,
      outlet: { select: { name: true } },
      items: { include: { ingredient: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      code: r.code,
      supplier: r.supplier?.name,
      outlet: r.outlet?.name,
      status: r.status,
      totalCost: num(r.totalCost),
      itemCount: r.items.length,
      createdAt: r.createdAt.toISOString(),
      receivedAt: r.receivedAt?.toISOString() ?? null,
    })),
  );
});

const schema = z.object({
  supplierId: z.string(),
  outletId: z.string(),
  items: z
    .array(
      z.object({
        ingredientId: z.string(),
        qty: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0),
      }),
    )
    .min(1),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("purchase.write");
  const body = schema.parse(await req.json());
  const totalCost = body.items.reduce((s, i) => s + i.qty * i.unitCost, 0);
  const seq = (await prisma.purchaseOrder.count()) + 1;
  const po = await prisma.purchaseOrder.create({
    data: {
      code: `PO-${new Date().getFullYear()}-${String(seq).padStart(6, "0")}`,
      supplierId: body.supplierId,
      outletId: body.outletId,
      totalCost,
      createdBy: user.id,
      items: { create: body.items },
    },
  });
  await audit({
    userId: user.id,
    action: "CREATE",
    entity: "purchaseOrder",
    entityId: po.id,
  });
  return ok(po, 201);
});
