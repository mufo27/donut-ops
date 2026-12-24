import { makeUpdateRoute, makeDeleteRoute } from "@/lib/crud";
import { masterFields } from "@/lib/masterFields";
const cfg = {
  toData: masterFields("customer", true),
  model: "customer" as const,
  permRead: "wholesale.read",
  permWrite: "wholesale.write",
  permDelete: "wholesale.write",
};
export const PUT = makeUpdateRoute(cfg);
export const DELETE = makeDeleteRoute(cfg);
