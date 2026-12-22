import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";

export const GET = handler(async () => {
  await requireAuth();
  const count = await prisma.notification.count({
    where: { userId: null, read: false },
  });
  return ok({ count });
});
