import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { assertScope } from "@/lib/scope";

export const PATCH = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("stockrequest.write");
    const rec = await prisma.stockRequest.findUnique({
      where: { id: params.id },
    });
    if (!rec) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งสินค้า", 404);
    assertScope(user, rec.outletId);
    if (rec.status !== "PENDING")
      throw new ApiError("VALIDATION", "ยกเลิกได้เฉพาะสถานะรอดำเนินการ");
    const upd = await prisma.stockRequest.update({
      where: { id: rec.id, status: "PENDING" },
      data: { status: "CANCELLED", handledAt: new Date(), handledBy: user.id },
    });
    await audit({
      userId: user.id,
      action: "CANCEL",
      entity: "stockRequest",
      entityId: rec.code,
      meta: { outletId: rec.outletId },
    });
    return ok({ status: upd.status });
  },
);
