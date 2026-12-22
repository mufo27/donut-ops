import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";

export const GET = handler(async () => {
  await requireAuth();
  const data = await prisma.notification.findMany({
    where: { userId: null },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return ok(data);
});
