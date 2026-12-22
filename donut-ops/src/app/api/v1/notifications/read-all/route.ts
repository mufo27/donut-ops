import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";

export const POST = handler(async () => {
  await requireAuth();
  const r = await prisma.notification.updateMany({
    where: { userId: null, read: false },
    data: { read: true },
  });
  return ok({ updated: r.count });
});
