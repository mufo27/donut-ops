import { makeUpdateRoute, makeDeleteRoute } from "@/lib/crud";
import { promotionUpdate } from "@/lib/promotionFields";
const cfg = {
  toData: (value: unknown) => promotionUpdate.parse(value),
  model: "promotion" as const,
  permRead: "master.read",
  permWrite: "master.write",
  permDelete: "master.delete",
};
export const PUT = makeUpdateRoute(cfg);
export const DELETE = makeDeleteRoute(cfg);
