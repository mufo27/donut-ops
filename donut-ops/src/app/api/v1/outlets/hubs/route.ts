import { prisma } from "@/lib/prisma";
import { handler, ok, requireAuth } from "@/lib/api";

export const GET = handler(async () => {
  await requireAuth();
  const data = await prisma.outlet.findMany({
    where: { type: "DISTRIBUTION_CENTER", active: true },
    orderBy: { code: "asc" },
  });
  return ok(data);
});
