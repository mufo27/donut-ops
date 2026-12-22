import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

export const PATCH = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("purchase.approve");
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: params.id },
    });
    if (!po) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งซื้อ", 404);
    if (po.status !== "DRAFT")
      throw new ApiError("VALIDATION", "อนุมัติได้เฉพาะสถานะร่าง");
    const updated = await prisma.purchaseOrder.update({
      where: { id: params.id },
      data: { status: "APPROVED", approvedBy: user.id },
    });
    await audit({
      userId: user.id,
      action: "APPROVE",
      entity: "purchaseOrder",
      entityId: params.id,
    });
    return ok(updated);
  },
);
