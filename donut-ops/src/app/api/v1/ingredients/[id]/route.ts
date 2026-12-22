import { makeUpdateRoute, makeDeleteRoute } from "@/lib/crud";
const cfg = {
  model: "ingredient" as const,
  permRead: "master.read",
  permWrite: "master.write",
  permDelete: "master.delete",
};
export const PUT = makeUpdateRoute(cfg);
export const DELETE = makeDeleteRoute(cfg);
