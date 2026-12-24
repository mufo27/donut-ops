import { makeListRoute, makeCreateRoute } from "@/lib/crud";
import { promotionCreate } from "@/lib/promotionFields";
const cfg = {
  toData: (value: unknown) => promotionCreate.parse(value),
  model: "promotion" as const,
  permRead: "master.read",
  permWrite: "master.write",
  permDelete: "master.delete",
  orderBy: { name: "asc" as const },
};
export const GET = makeListRoute(cfg);
export const POST = makeCreateRoute(cfg);
