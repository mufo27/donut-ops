import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";
import { notifWhere } from "@/lib/notify";

export const POST = handler(async () => {
  const user = await requireAuth();
  const unread = await prisma.notification.findMany({
    where: { ...notifWhere(user), reads: { none: { userId: user.id } } },
    select: { id: true },
  });
  if (unread.length) {
    await prisma.notificationRead.createMany({
      data: unread.map((n) => ({ notificationId: n.id, userId: user.id })),
      skipDuplicates: true,
    });
  }
  return ok({ updated: unread.length });
});
