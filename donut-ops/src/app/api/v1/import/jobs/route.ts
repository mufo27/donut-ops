import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm } from "@/lib/api";

export const GET = handler(async () => {
  await requirePerm("master.write");
  const rows = await prisma.importJob.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  return ok(
    rows.map((r) => ({
      id: r.id,
      type: r.type,
      fileName: r.fileName,
      totalRows: r.totalRows,
      okRows: r.okRows,
      errorRows: r.errorRows,
      status: r.status,
      createdAt: r.createdAt.toISOString(),
      errors: r.errors,
    })),
  );
});
