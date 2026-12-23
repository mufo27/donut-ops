import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { assertScope } from "@/lib/scope";
import { departTrip } from "@/lib/trip";
import { audit } from "@/lib/audit";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("trip.write");
    const trip = await prisma.deliveryTrip.findUnique({
      where: { id: params.id },
    });
    if (!trip) throw new ApiError("NOT_FOUND", "ไม่พบรอบส่ง", 404);
    assertScope(user, trip.dcId);
    const r = await departTrip(trip.id, user.id);
    await audit({
      userId: user.id,
      action: "DEPART",
      entity: "deliveryTrip",
      entityId: trip.code,
      meta: r,
    });
    return ok({ status: "DEPARTED", dispatched: r.dispatched, failed: 0 });
  },
);
