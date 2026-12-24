import { z } from "zod";
import { reportDays } from "@/lib/reportPeriod";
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
  const days = reportDays(url.searchParams, 7, "days");
  const horizon = z.coerce
    .number()
    .int()
    .nonnegative()
    .max(3660)
    .parse(url.searchParams.get("horizon") ?? 0);
  if (![7, 14, 30].includes(days) || ![0, 1, 3, 7].includes(horizon))
    throw new ApiError("VALIDATION", "ช่วงเวลาไม่ถูกต้อง");
  const data = await replenishmentSuggestion(outletId, days, horizon);
  return ok(data);
});
