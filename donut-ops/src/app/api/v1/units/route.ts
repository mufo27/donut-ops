import { makeListRoute, makeCreateRoute } from "@/lib/crud";
const cfg = {
  model: "unit" as const,
  permRead: "master.read",
  permWrite: "master.write",
  permDelete: "master.delete",
  searchField: "name",
  orderBy: { name: "asc" as const },
};
export const GET = makeListRoute(cfg);
export const POST = makeCreateRoute(cfg);
