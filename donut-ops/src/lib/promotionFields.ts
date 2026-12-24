import { z } from "zod";
const instant = z
  .string()
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  .nullish();
const fields = z.object({
  name: z.string().trim().min(1),
  type: z.enum(["BUY_X_GET_Y", "PERCENT_OFF", "SET_PRICE"]),
  scope: z.enum(["ALL", "PRODUCT", "CATEGORY"]).default("ALL"),
  scopeId: z.string().trim().min(1).nullish(),
  percent: z.number().positive().max(100).nullish(),
  buyQty: z.number().int().positive().nullish(),
  getQty: z.number().int().positive().nullish(),
  bundlePrice: z.number().nonnegative().nullish(),
  active: z.boolean().optional(),
  validFrom: instant,
  validTo: instant,
});
function validRange(p: { validFrom?: Date | null; validTo?: Date | null }) {
  return !p.validFrom || !p.validTo || p.validFrom < p.validTo;
}
const rangeError = "เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม";
export const promotionCreate = fields
  .refine(validRange, rangeError)
  .refine((p) => p.scope === "ALL" || !!p.scopeId, "กรุณาเลือกสินค้าหรือหมวด")
  .refine(
    (p) =>
      p.type === "BUY_X_GET_Y"
        ? !!p.buyQty && !!p.getQty
        : p.type === "PERCENT_OFF"
          ? p.percent != null
          : p.bundlePrice != null,
    "กรุณากำหนดเงื่อนไขส่วนลด",
  );
export const promotionUpdate = fields
  .partial()
  .refine(
    (p) => "validFrom" in p === "validTo" in p,
    "กรุณาส่งวันเริ่มและวันสิ้นสุดพร้อมกัน หรือใช้ null",
  )
  .refine(validRange, rangeError);
