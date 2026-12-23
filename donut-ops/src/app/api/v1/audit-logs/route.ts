import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm } from "@/lib/api";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("audit.read");
  const url = new URL(req.url);
  const entity = url.searchParams.get("entity") || undefined;
  const rows = await prisma.auditLog.findMany({
    where: {
      entity,
      ...(user.scopeOutlets === null
        ? {}
        : {
            OR: user.scopeOutlets.map((id) => ({
              meta: { path: ["outletId"], equals: id },
            })),
          }),
    },
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      user: r.user?.name ?? "-",
      action: r.action,
      entity: r.entity,
      entityId: r.entityId,
      reason:
        r.meta &&
        typeof r.meta === "object" &&
        !Array.isArray(r.meta) &&
        typeof r.meta.reason === "string"
          ? r.meta.reason
          : null,
    })),
  );
});
