import { makeUpdateRoute, makeDeleteRoute } from "@/lib/crud";
const cfg = {
  model: "outlet" as const,
  permRead: "franchise.read",
  permWrite: "franchise.write",
  permDelete: "franchise.write",
};
export const PUT = makeUpdateRoute(cfg);
export const DELETE = makeDeleteRoute(cfg);
