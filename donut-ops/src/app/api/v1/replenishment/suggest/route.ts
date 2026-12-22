import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { assertScope, defaultOutlet } from "@/lib/scope";
import { replenishmentSuggestion } from "@/lib/replenish";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("replenishment.read");
  const url = new URL(req.url);
  const outletId = url.searchParams.get("outletId") || defaultOutlet(user);
  if (!outletId) throw new ApiError("VALIDATION", "ต้องระบุสาขา", 422);
  assertScope(user, outletId);
  const data = await replenishmentSuggestion(outletId);
  return ok(data);
});