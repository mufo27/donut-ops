import { makeListRoute, makeCreateRoute } from "@/lib/crud";
const cfg = {
  model: "franchisee" as const,
  permRead: "franchise.read",
  permWrite: "franchise.write",
  permDelete: "franchise.write",
  searchField: "name",
  include: { outlets: { select: { id: true, name: true, type: true } } },
  orderBy: { name: "asc" as const },
};
export const GET = makeListRoute(cfg);
export const POST = makeCreateRoute(cfg);
