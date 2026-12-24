import { makeListRoute, makeCreateRoute } from "@/lib/crud";
import { masterFields } from "@/lib/masterFields";
const cfg = {
  toData: masterFields("customer", false),
  model: "customer" as const,
  permRead: "wholesale.read",
  permWrite: "wholesale.write",
  permDelete: "wholesale.write",
  searchField: "name",
  orderBy: { name: "asc" as const },
};
export const GET = makeListRoute(cfg);
export const POST = makeCreateRoute(cfg);
