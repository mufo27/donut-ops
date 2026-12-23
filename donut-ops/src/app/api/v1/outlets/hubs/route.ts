import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";

export const GET = handler(async () => {
  const user = await requireAuth();
  const data = await prisma.outlet.findMany({
    where: {
      type: "DISTRIBUTION_CENTER",
      active: true,
      ...(user.roleName === "DC_STAFF"
        ? { id: { in: user.scopeOutlets ?? [] } }
        : {}),
    },
    orderBy: { code: "asc" },
  });
  return ok(data);
});
