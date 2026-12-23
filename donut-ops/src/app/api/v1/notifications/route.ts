import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";
import { notifWhere } from "@/lib/notify";

export const GET = handler(async () => {
  const user = await requireAuth();
  const rows = await prisma.notification.findMany({
    where: notifWhere(user),
    include: {
      reads: { where: { userId: user.id }, select: { id: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const data = rows.map(({ reads, ...n }) => ({
    ...n,
    read: reads.length > 0,
  }));
  return ok(data);
});
