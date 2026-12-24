import { z } from "zod";
import { ok, handler, requirePerm } from "@/lib/api";
import { financialRows, thaiStart } from "@/lib/finance";
export const GET = handler(async (req: Request) => {
  const user = await requirePerm("finance.read"),
    p = new URL(req.url).searchParams;
  return ok(
    await financialRows(
      user,
      p.get("outletId") || undefined,
      p.has("from") ? new Date(p.get("from")!) : thaiStart(),
      p.has("to") ? new Date(p.get("to")!) : new Date(),
      p.get("region") || undefined,
      z
        .enum(["RETAIL", "WHOLESALE"])
        .optional()
        .parse(p.get("orderType") || undefined),
    ),
  );
});
