import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("stockrequest.write");
    const rec = await prisma.stockRequest.findUnique({
      where: { id: params.id },
    });
    if (!rec) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งสินค้า", 404);
    if (rec.status !== "PENDING")
      throw new ApiError("VALIDATION", "ปฏิเสธได้เฉพาะสถานะรอดำเนินการ");
    if (user.scopeOutlets && !user.scopeOutlets.includes(rec.hubId))
      throw new ApiError("OUT_OF_SCOPE", "ไม่ใช่ใบสั่งสินค้าศูนย์กระจายสินค้าของคุณ", 403);
    const upd = await prisma.stockRequest.update({
      where: { id: rec.id },
      data: { status: "REJECTED", handledAt: new Date(), handledBy: user.id },
    });
    await audit({
      userId: user.id,
      action: "REJECT",
      entity: "stockRequest",
      entityId: rec.code,
    });
    return ok({ status: upd.status });
  },
);
