import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { notifyStockRequestResult } from "@/lib/notify";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("stockrequest.review");
    const rec = await prisma.stockRequest.findUnique({
      where: { id: params.id },
    });
    if (!rec) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งสินค้า", 404);
    if (user.scopeOutlets && !user.scopeOutlets.includes(rec.hubId))
      throw new ApiError("OUT_OF_SCOPE", "ไม่มีสิทธิ์จัดการคำขอของศูนย์นี้", 403);
    if (rec.status !== "PENDING")
      throw new ApiError("VALIDATION", "ปฏิเสธได้เฉพาะสถานะรอดำเนินการ");

    const upd = await prisma.stockRequest.update({
      where: { id: rec.id, status: "PENDING" },
      data: { status: "REJECTED", handledAt: new Date(), handledBy: user.id },
    });
    const hub = await prisma.outlet.findUnique({
      where: { id: rec.hubId },
      select: { name: true },
    });
    await audit({
      userId: user.id,
      action: "REJECT",
      entity: "stockRequest",
      entityId: rec.code,
      meta: { outletId: rec.outletId },
    });
    await notifyStockRequestResult({
      code: rec.code,
      outletId: rec.outletId,
      hubName: hub?.name,
      status: "REJECTED",
    });
    return ok({ status: upd.status });
  },
);
