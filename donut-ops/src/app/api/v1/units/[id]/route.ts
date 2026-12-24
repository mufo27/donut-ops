import { makeUpdateRoute, makeDeleteRoute } from "@/lib/crud";
import { masterFields } from "@/lib/masterFields";
const cfg = {
  toData: masterFields("unit", true),
  model: "unit" as const,
  permRead: "master.read",
  permWrite: "master.write",
  permDelete: "master.delete",
};
export const PUT = makeUpdateRoute(cfg);
export const DELETE = makeDeleteRoute(cfg);
