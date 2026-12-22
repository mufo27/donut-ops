import { makeListRoute, makeCreateRoute } from "@/lib/crud";
const cfg = {
  model: "product" as const,
  permRead: "master.read",
  permWrite: "master.write",
  permDelete: "master.delete",
  searchField: "name",
  include: { category: true },
  orderBy: { sku: "asc" as const },
};
export const GET = makeListRoute(cfg);
export const POST = makeCreateRoute(cfg);
