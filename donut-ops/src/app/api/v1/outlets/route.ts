import { makeListRoute, makeCreateRoute } from "@/lib/crud";
import { masterFields } from "@/lib/masterFields";
const cfg = {
  toData: masterFields("outlet", false),
  model: "outlet" as const,
  permRead: "franchise.read",
  permWrite: "franchise.write",
  permDelete: "franchise.write",
  include: { franchisee: true, hub: true },
  orderBy: { code: "asc" as const },
};
export const GET = makeListRoute(cfg);
export const POST = makeCreateRoute(cfg);
