import { mayApprovePurchase } from "@/lib/purchase";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";
import { notifyPoApproved } from "@/lib/notify";
import { num } from "@/lib/api";

export const PATCH = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("purchase.approve");
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: params.id },
      include: { outlet: { select: { region: true, type: true } } },
    });
    if (!po) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งซื้อ", 404);
    assertScope(user, po.outletId);
    if (po.status !== "DRAFT")
      throw new ApiError("IDEMPOTENT_CONFLICT", "เอกสารผ่านการดำเนินการแล้ว", 409);
    if (!mayApprovePurchase(user, po))
      throw new ApiError(
        "FORBIDDEN",
        "อนุมัติได้เฉพาะงานที่รับผิดชอบและไม่ได้สร้างเอง",
        403,
      );
    const updated = await prisma.$transaction(async (tx) => {
      const claimed = await tx.purchaseOrder.updateMany({
        where: {
          id: po.id,
          status: "DRAFT",
          outletId: po.outletId,
          outlet: { region: po.outlet.region, type: "DISTRIBUTION_CENTER" },
        },
        data: { status: "APPROVED", approvedBy: user.id },
      });
      if (!claimed.count)
        throw new ApiError(
          "IDEMPOTENT_CONFLICT",
          "อนุมัติได้เฉพาะใบสั่งซื้อฉบับร่าง",
          409,
        );
      return tx.purchaseOrder.findUniqueOrThrow({ where: { id: po.id } });
    });
    await audit({
      userId: user.id,
      action: "APPROVE",
      entity: "purchaseOrder",
      entityId: params.id,
      meta: { outletId: po.outletId },
    });
    await notifyPoApproved({
      id: po.id,
      code: po.code,
      outletId: po.outletId,
      totalCost: num(po.totalCost),
    });
    return ok(updated);
  },
);
