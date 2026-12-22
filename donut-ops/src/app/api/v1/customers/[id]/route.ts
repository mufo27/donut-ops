import { makeUpdateRoute, makeDeleteRoute } from "@/lib/crud";
const cfg = {
  model: "customer" as const,
  permRead: "wholesale.read",
  permWrite: "wholesale.write",
  permDelete: "wholesale.write",
};
export const PUT = makeUpdateRoute(cfg);
export const DELETE = makeDeleteRoute(cfg);
