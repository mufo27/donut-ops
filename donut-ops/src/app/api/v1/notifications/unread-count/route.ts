import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";
import { notifWhere } from "@/lib/notify";

export const GET = handler(async () => {
  const user = await requireAuth();
  const count = await prisma.notification.count({
    where: { ...notifWhere(user), reads: { none: { userId: user.id } } },
  });
  return ok({ count });
});
