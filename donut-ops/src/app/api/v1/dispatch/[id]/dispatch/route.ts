import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { dispatchOrder } from "@/lib/dispatch";
import { audit } from "@/lib/audit";
import { notifyDispatched } from "@/lib/notify";

export const PATCH = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("dispatch.write");
    const doRec = await prisma.dispatchOrder.findUnique({
      where: { id: params.id },
      include: { items: true },
    });
    if (!doRec) throw new ApiError("NOT_FOUND", "ไม่พบใบส่งสินค้า", 404);
    if (doRec.status !== "DRAFT")
      throw new ApiError("IDEMPOTENT_CONFLICT", "ส่งได้เฉพาะสถานะร่าง (ส่งซ้ำไม่ได้)", 409);
    if (doRec.tripId) {
      const trip = await prisma.deliveryTrip.findUnique({ where: { id: doRec.tripId } });
      if (trip && trip.status !== "PLANNED")
        throw new ApiError("VALIDATION", "ใบนี้ผูกกับรอบส่งที่ออกไปแล้ว ต้องดำเนินการผ่านรอบส่ง", 422);
    }
    // scope: hub ส่งได้จากศูนย์ตัวเอง · manager ส่งได้เฉพาะใบที่ไปสาขาในโซน
    if (user.scopeOutlets) {
      const hubIn = user.scopeOutlets.includes(doRec.fromHubId);
      const destIn = user.scopeOutlets.includes(doRec.toOutletId);
      if (user.roleName === "DC_STAFF" && !hubIn)
        throw new ApiError("OUT_OF_SCOPE", "ส่งได้เฉพาะจากศูนย์กระจายสินค้าของคุณ", 403);
      if (user.roleName === "NETWORK_MANAGER" && !destIn)
        throw new ApiError("OUT_OF_SCOPE", "ส่งได้เฉพาะใบที่ไปสาขาในโซนของคุณ", 403);
      if (
        user.roleName !== "DC_STAFF" &&
        user.roleName !== "NETWORK_MANAGER" &&
        !hubIn &&
        !destIn
      )
        throw new ApiError("OUT_OF_SCOPE", "ไม่มีสิทธิ์ส่งสินค้าใบนี้", 403);
    }
    await prisma.$transaction((tx) => dispatchOrder(tx, doRec, user.id));
    const sentItems = await prisma.dispatchOrderItem.findMany({
      where: { dispatchId: doRec.id },
    });
    await audit({
      userId: user.id,
      action: "DISPATCH",
      entity: "dispatchOrder",
      entityId: doRec.code,
    });
    const totalQty = doRec.items.reduce((a, i) => a + num(i.qty), 0);
    await notifyDispatched(doRec.code, doRec.toOutletId, totalQty);
    return ok({
      status: "DISPATCHED",
      hubStockOut: true,
      allocations: sentItems.map((i) => ({
        productId: i.productId,
        lots: i.lotAllocations ?? [],
      })),
    });
  },
);
