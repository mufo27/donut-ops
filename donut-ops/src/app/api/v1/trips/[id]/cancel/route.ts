import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";

export const PATCH = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("trip.write");
    const trip = await prisma.deliveryTrip.findUnique({
      where: { id: params.id },
      include: { dispatches: { select: { id: true } } },
    });
    if (!trip) throw new ApiError("NOT_FOUND", "ไม่พบรอบส่ง", 404);
    assertScope(user, trip.dcId);
    if (trip.status !== "PLANNED")
      throw new ApiError(
        "VALIDATION",
        "ยกเลิกได้เฉพาะรอบที่ยังไม่ออก (PLANNED)",
        422,
      );
    await prisma.$transaction(async (tx) => {
      const claim = await tx.deliveryTrip.updateMany({
        where: { id: trip.id, status: "PLANNED" },
        data: { status: "CANCELLED" },
      });
      if (!claim.count)
        throw new ApiError("IDEMPOTENT_CONFLICT", "สถานะรอบส่งเปลี่ยนแล้ว", 409);
      // ถอด DO ออกจากรอบก่อนยกเลิก
      await tx.dispatchOrder.updateMany({
        where: { tripId: trip.id },
        data: { tripId: null },
      });
    });
    await audit({
      userId: user.id,
      action: "CANCEL",
      entity: "deliveryTrip",
      entityId: trip.code,
    });
    return ok({ status: "CANCELLED" });
  },
);
