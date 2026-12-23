import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { assertScope } from "@/lib/scope";
import { completeTrip } from "@/lib/trip";
import { audit } from "@/lib/audit";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("trip.write");
    const trip = await prisma.deliveryTrip.findUnique({
      where: { id: params.id },
    });
    if (!trip) throw new ApiError("NOT_FOUND", "ไม่พบรอบส่ง", 404);
    assertScope(user, trip.dcId);
    await completeTrip(trip.id, user.id);
    await audit({
      userId: user.id,
      action: "COMPLETE",
      entity: "deliveryTrip",
      entityId: trip.code,
    });
    return ok({ status: "COMPLETED" });
  },
);
