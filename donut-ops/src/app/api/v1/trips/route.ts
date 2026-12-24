import { attachDrafts } from "@/lib/trip";
import { documentCode } from "@/lib/document";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { assertScope, defaultOutlet } from "@/lib/scope";
import { audit } from "@/lib/audit";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("trip.read");
  const url = new URL(req.url);
  const status = url.searchParams.get("status") || undefined;
  const outletId = url.searchParams.get("outletId") || undefined;
  const where: any = { ...(status ? { status } : {}) };
  if (outletId) assertScope(user, outletId);
  const ids = outletId ? [outletId] : user.scopeOutlets;
  const inbound =
    user.roleName === "STORE_MANAGER" || user.roleName === "NETWORK_MANAGER";
  if (ids) {
    if (inbound) where.dispatches = { some: { toOutletId: { in: ids } } };
    else where.dcId = { in: ids };
  }
  const rows = await prisma.deliveryTrip.findMany({
    where,
    include: {
      dc: { select: { name: true } },
      creator: { select: { name: true } },
      dispatches: {
        where: inbound && ids ? { toOutletId: { in: ids } } : undefined,
        select: {
          id: true,
          code: true,
          status: true,
          toOutlet: { select: { name: true } },
        },
      },
    },
    orderBy: [{ scheduledDate: "desc" }, { createdAt: "desc" }],
    take: 100,
  });
  return ok(
    rows.map((t) => ({
      id: t.id,
      code: t.code,
      dcId: t.dcId,
      dc: t.dc?.name,
      routeName: t.routeName,
      scheduledDate: t.scheduledDate.toISOString().slice(0, 10),
      driverName: t.driverName,
      note: t.note,
      status: t.status,
      createdBy: t.creator?.name ?? null,
      departedAt: t.departedAt?.toISOString() ?? null,
      completedAt: t.completedAt?.toISOString() ?? null,
      doCount: t.dispatches.length,
      receivedCount: t.dispatches.filter((d) => d.status === "RECEIVED").length,
      dispatches: t.dispatches.map((d) => ({
        id: d.id,
        code: d.code,
        status: d.status,
        toOutlet: d.toOutlet?.name,
      })),
    })),
  );
});

const schema = z.object({
  dcId: z.string().optional(),
  routeName: z.string().min(1),
  scheduledDate: z.coerce.date(),
  driverName: z.string().optional(),
  note: z.string().optional(),
  dispatchIds: z.array(z.string()).optional(),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("trip.write");
  const body = schema.parse(await req.json());
  const dcId = body.dcId ?? defaultOutlet(user);
  if (!dcId) throw new ApiError("VALIDATION", "ต้องระบุศูนย์กระจายสินค้า (DC)", 422);
  assertScope(user, dcId);
  const dc = await prisma.outlet.findUnique({ where: { id: dcId } });
  if (!dc || dc.type !== "DISTRIBUTION_CENTER")
    throw new ApiError("VALIDATION", "รอบส่งสร้างได้เฉพาะที่ DC", 422);

  if (body.dispatchIds?.length) {
    const dos = await prisma.dispatchOrder.findMany({
      where: { id: { in: body.dispatchIds } },
    });
    if (dos.length !== body.dispatchIds.length)
      throw new ApiError("NOT_FOUND", "มีใบส่งที่ไม่พบในระบบ", 404);
    for (const d of dos) {
      if (d.fromHubId !== dcId)
        throw new ApiError("VALIDATION", `ใบ ${d.code} ไม่ได้ส่งจาก DC นี้`, 422);
      if (d.status !== "DRAFT")
        throw new ApiError(
          "VALIDATION",
          `ใบ ${d.code} ไม่ใช่สถานะร่าง ผูกเข้ารอบไม่ได้`,
          422,
        );
      if (d.tripId)
        throw new ApiError("VALIDATION", `ใบ ${d.code} ผูกกับรอบอื่นอยู่แล้ว`, 422);
    }
  }
  const trip = await prisma.$transaction(async (tx) => {
    const created = await tx.deliveryTrip.create({
      data: {
        code: await documentCode("TRIP", tx),
        dcId,
        routeName: body.routeName,
        scheduledDate: body.scheduledDate,
        driverName: body.driverName ?? null,
        note: body.note ?? null,
        createdBy: user.id,
      },
    });
    await attachDrafts(tx, created.id, dcId, body.dispatchIds ?? []);
    return created;
  });
  await audit({
    userId: user.id,
    action: "CREATE",
    entity: "deliveryTrip",
    entityId: trip.id,
  });
  return ok(trip, 201);
});
