import { makeListRoute, makeCreateRoute } from "@/lib/crud";
import { masterFields } from "@/lib/masterFields";
const cfg = {
  toData: masterFields("unit", false),
  model: "unit" as const,
  permRead: "master.read",
  permWrite: "master.write",
  permDelete: "master.delete",
  searchField: "name",
  orderBy: { name: "asc" as const },
};
export const GET = makeListRoute(cfg);
export const POST = makeCreateRoute(cfg);
