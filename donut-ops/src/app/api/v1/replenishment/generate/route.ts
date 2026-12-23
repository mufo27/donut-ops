import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { assertScope, defaultOutlet } from "@/lib/scope";
import { replenishmentSuggestion, generateAutoRequest } from "@/lib/replenish";
import {
  notifyStockRequestCreated,
  notifyAutoReplenishCreated,
} from "@/lib/notify";
import { audit } from "@/lib/audit";

const schema = z.object({
  outletId: z.string().optional(),
  items: z
    .array(
      z.object({ productId: z.string(), qty: z.coerce.number().positive() }),
    )
    .optional(),
});

// ร่างใบขอสินค้า AUTO จากคำแนะนำ (ไม่ส่ง items = ใช้ทุกรายการที่แนะนำ > 0)
export const POST = handler(async (req: Request) => {
  const user = await requirePerm("replenishment.write");
  const body = schema.parse(await req.json());
  const outletId = body.outletId ?? defaultOutlet(user);
  if (!outletId) throw new ApiError("VALIDATION", "ต้องระบุสาขา", 422);
  assertScope(user, outletId);

  let items = body.items;
  if (!items) {
    const suggestions = await replenishmentSuggestion(outletId);
    items = suggestions
      .filter((s) => s.suggestedQty > 0)
      .map((s) => ({ productId: s.productId, qty: s.suggestedQty }));
  }
  const sr = await generateAutoRequest(outletId, items);
  const outlet = await prisma.outlet.findUnique({ where: { id: outletId } });
  const totalQty = sr.items.reduce((s, i) => s + Number(i.qty), 0);
  await notifyStockRequestCreated(
    sr.code,
    outlet?.name ?? "",
    sr.hubId,
    totalQty,
  );
  await notifyAutoReplenishCreated(sr.code, outletId, totalQty);
  await audit({
    userId: user.id,
    action: "GENERATE_AUTO_SR",
    entity: "stockRequest",
    entityId: sr.code,
    meta: { outletId, items: items.length },
  });
  return ok(
    { id: sr.id, code: sr.code, status: sr.status, source: sr.source },
    201,
  );
});
