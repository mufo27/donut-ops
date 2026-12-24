import { documentCode } from "@/lib/document";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { assertScope } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("dispatch.read");
  const url = new URL(req.url);
  const status = url.searchParams.get("status") || undefined;
  const outletId = url.searchParams.get("outletId") || undefined;
  if (outletId) assertScope(user, outletId);
  const ids = outletId ? [outletId] : user.scopeOutlets;
  const rows = await prisma.dispatchOrder.findMany({
    where: {
      ...(status ? { status: status as any } : {}),
      ...(ids
        ? { OR: [{ fromHubId: { in: ids } }, { toOutletId: { in: ids } }] }
        : {}),
    },
    include: {
      fromHub: { select: { name: true } },
      toOutlet: { select: { name: true } },
      creator: { select: { name: true } },
      dispatcher: { select: { name: true } },
      receiver: { select: { name: true } },
      trip: { select: { id: true, code: true, routeName: true, status: true } },
      items: { include: { product: { select: { name: true, sku: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      code: r.code,
      fromHub: r.fromHub?.name,
      toOutlet: r.toOutlet?.name,
      toOutletId: r.toOutletId,
      fromHubId: r.fromHubId,
      status: r.status,
      trip: r.trip
        ? {
            id: r.trip.id,
            code: r.trip.code,
            routeName: r.trip.routeName,
            status: r.trip.status,
          }
        : null,
      note: r.note,
      itemCount: r.items.length,
      qty: r.items.reduce((s, i) => s + num(i.qty), 0),
      qtyReceived: r.items.reduce((s, i) => s + num(i.qtyReceived), 0),
      createdAt: r.createdAt.toISOString(),
      dispatchedAt: r.dispatchedAt?.toISOString() ?? null,
      receivedAt: r.receivedAt?.toISOString() ?? null,
      createdBy: r.creator?.name ?? null,
      dispatchedBy: r.dispatcher?.name ?? null,
      receivedBy: r.receiver?.name ?? null,
      items: r.items.map((i) => ({
        productId: i.productId,
        name: i.product?.name,
        sku: i.product?.sku,
        qty: num(i.qty),
        qtyReceived: i.qtyReceived != null ? num(i.qtyReceived) : null,
      })),
    })),
  );
});

const schema = z.object({
  fromHubId: z.string(),
  toOutletId: z.string(),
  tripId: z.string().optional(),
  note: z.string().optional(),
  items: z
    .array(
      z.object({ productId: z.string(), qty: z.coerce.number().positive() }),
    )
    .min(1),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("dispatch.write");
  const body = schema.parse(await req.json());
  assertScope(user, body.fromHubId);
  if (new Set(body.items.map((i) => i.productId)).size !== body.items.length)
    throw new ApiError("VALIDATION", "สินค้าซ้ำในใบส่ง", 422);
  const destination = await prisma.outlet.findFirst({
    where: {
      id: body.toOutletId,
      active: true,
      hubId: body.fromHubId,
      hub: { type: "DISTRIBUTION_CENTER", active: true },
    },
  });
  if (!destination)
    throw new ApiError(
      "OUT_OF_SCOPE",
      "สาขาปลายทางไม่ได้อยู่ในความรับผิดชอบของศูนย์นี้",
      403,
    );
  if (body.tripId) {
    const trip = await prisma.deliveryTrip.findUnique({
      where: { id: body.tripId },
    });
    if (!trip) throw new ApiError("NOT_FOUND", "ไม่พบรอบส่ง", 404);
    if (trip.dcId !== body.fromHubId)
      throw new ApiError("VALIDATION", "รอบส่งต้องเป็นของ DC ต้นทางเดียวกัน", 422);
    if (trip.status !== "PLANNED")
      throw new ApiError(
        "VALIDATION",
        "ผูกใบส่งได้เฉพาะรอบที่ยังไม่ออก (PLANNED)",
        422,
      );
  }
  const doRec = await prisma.$transaction(async (tx) => {
    if (body.tripId) {
      const claim = await tx.deliveryTrip.updateMany({
        where: { id: body.tripId, dcId: body.fromHubId, status: "PLANNED" },
        data: { status: "PLANNED" },
      });
      if (!claim.count)
        throw new ApiError("IDEMPOTENT_CONFLICT", "สถานะรอบส่งเปลี่ยนแล้ว", 409);
    }
    return tx.dispatchOrder.create({
      data: {
        code: await documentCode("DO", tx),
        fromHubId: body.fromHubId,
        toOutletId: body.toOutletId,
        tripId: body.tripId ?? null,
        note: body.note,
        createdBy: user.id,
        items: { create: body.items },
      },
    });
  });
  await audit({
    userId: user.id,
    action: "CREATE",
    entity: "dispatchOrder",
    entityId: doRec.id,
    meta: { outletId: doRec.toOutletId },
  });
  return ok(doRec, 201);
});
