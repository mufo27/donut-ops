import { makeUpdateRoute, makeDeleteRoute } from "@/lib/crud";
import { masterFields } from "@/lib/masterFields";
const cfg = {
  toData: masterFields("outlet", true),
  model: "outlet" as const,
  permRead: "franchise.read",
  permWrite: "franchise.write",
  permDelete: "franchise.write",
};
export const PUT = makeUpdateRoute(cfg);
export const DELETE = makeDeleteRoute(cfg);
