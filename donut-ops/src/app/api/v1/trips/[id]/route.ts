import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";

async function loadTrip(id: string) {
  const trip = await prisma.deliveryTrip.findUnique({
    where: { id },
    include: {
      dc: { select: { name: true } },
      creator: { select: { name: true } },
      dispatches: {
        include: {
          toOutlet: { select: { name: true } },
          items: {
            include: { product: { select: { name: true, sku: true } } },
          },
        },
      },
    },
  });
  if (!trip) throw new ApiError("NOT_FOUND", "ไม่พบรอบส่ง", 404);
  return trip;
}

export const GET = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("trip.read");
    const trip = await loadTrip(params.id);
    if (
      user.roleName === "STORE_MANAGER" ||
      user.roleName === "NETWORK_MANAGER"
    ) {
      trip.dispatches = trip.dispatches.filter((d) =>
        user.scopeOutlets?.includes(d.toOutletId),
      );
      if (!trip.dispatches.length)
        throw new ApiError("OUT_OF_SCOPE", "ไม่มีสิทธิ์ดูรอบส่งนี้", 403);
    } else assertScope(user, trip.dcId);
    return ok({
      ...trip,
      scheduledDate: trip.scheduledDate.toISOString().slice(0, 10),
      dispatches: trip.dispatches.map((d) => ({
        id: d.id,
        code: d.code,
        status: d.status,
        toOutlet: d.toOutlet?.name,
        qty: d.items.reduce((s, i) => s + num(i.qty), 0),
        items: d.items.map((i) => ({
          productId: i.productId,
          name: i.product?.name,
          qty: num(i.qty),
          qtyReceived: i.qtyReceived != null ? num(i.qtyReceived) : null,
        })),
      })),
    });
  },
);

const patchSchema = z.object({
  routeName: z.string().min(1).optional(),
  scheduledDate: z.coerce.date().optional(),
  driverName: z.string().optional(),
  note: z.string().optional(),
  addDispatchIds: z.array(z.string()).optional(),
  removeDispatchIds: z.array(z.string()).optional(),
});

export const PATCH = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("trip.write");
    const body = patchSchema.parse(await req.json());
    const trip = await loadTrip(params.id);
    assertScope(user, trip.dcId);
    if (trip.status !== "PLANNED")
      throw new ApiError("VALIDATION", "แก้รอบได้เฉพาะสถานะ PLANNED", 422);

    if (body.addDispatchIds?.length) {
      const dos = await prisma.dispatchOrder.findMany({
        where: { id: { in: body.addDispatchIds } },
      });
      for (const d of dos) {
        if (d.fromHubId !== trip.dcId || d.status !== "DRAFT" || d.tripId)
          throw new ApiError(
            "VALIDATION",
            `ใบ ${d.code} ผูกเข้ารอบนี้ไม่ได้ (ต้องเป็นร่างจาก DC เดียวกันและยังไม่ผูกรอบ)`,
            422,
          );
      }
    }
    if (body.removeDispatchIds?.length) {
      const inTrip = new Set(trip.dispatches.map((d) => d.id));
      for (const id of body.removeDispatchIds)
        if (!inTrip.has(id))
          throw new ApiError("VALIDATION", "ใบส่งไม่ได้อยู่ในรอบนี้", 422);
    }
    await prisma.$transaction(async (tx) => {
      await tx.deliveryTrip.update({
        where: { id: trip.id },
        data: {
          ...(body.routeName !== undefined
            ? { routeName: body.routeName }
            : {}),
          ...(body.scheduledDate !== undefined
            ? { scheduledDate: body.scheduledDate }
            : {}),
          ...(body.driverName !== undefined
            ? { driverName: body.driverName }
            : {}),
          ...(body.note !== undefined ? { note: body.note } : {}),
          ...(body.addDispatchIds?.length
            ? {
                dispatches: {
                  connect: body.addDispatchIds.map((id) => ({ id })),
                },
              }
            : {}),
        },
      });
      if (body.removeDispatchIds?.length)
        await tx.dispatchOrder.updateMany({
          where: { id: { in: body.removeDispatchIds } },
          data: { tripId: null },
        });
    });
    await audit({
      userId: user.id,
      action: "UPDATE",
      entity: "deliveryTrip",
      entityId: trip.id,
    });
    return ok({ updated: true });
  },
);
