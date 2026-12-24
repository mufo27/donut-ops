import { reportDays } from "@/lib/reportPeriod";
import { assertScope } from "@/lib/scope";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { purchaseSuggestion } from "@/lib/forecast";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("forecast.read");
  const url = new URL(req.url);
  const dcId =
    url.searchParams.get("dcId") ||
    url.searchParams.get("hubId") ||
    user.outletId ||
    undefined;
  if (!dcId && user.scopeOutlets !== null)
    throw new ApiError("OUT_OF_SCOPE", "กรุณาเลือกศูนย์ที่ได้รับมอบหมาย", 403);
  if (dcId) {
    assertScope(user, dcId);
    const dc = await prisma.outlet.findFirst({
      where: { id: dcId, type: "DISTRIBUTION_CENTER", active: true },
    });
    if (!dc) throw new ApiError("VALIDATION", "กรุณาเลือกศูนย์กระจายสินค้า", 422);
  }
  const days = reportDays(url.searchParams, 7, "days");
  return ok(await purchaseSuggestion(dcId, days));
});
