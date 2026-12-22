import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth, ApiError } from "@/lib/api";
import { notifWhere } from "@/lib/notify";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requireAuth();
    const visible = await prisma.notification.findFirst({
      where: { id: params.id, ...notifWhere(user) },
      select: { id: true },
    });
    if (!visible) throw new ApiError("NOT_FOUND", "ไม่พบการแจ้งเตือนนี้", 404);
    await prisma.notificationRead.upsert({
      where: {
        notificationId_userId: { notificationId: visible.id, userId: user.id },
      },
      create: { notificationId: visible.id, userId: user.id },
      update: {},
    });
    return ok({ id: visible.id, read: true });
  },
);
