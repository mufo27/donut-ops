import { z } from "zod";
import { CustomerType, PriceTier, OutletType } from "@prisma/client";
const text = z.string().trim().min(1);
const named = z.object({ name: text });
const reference = z.preprocess(
  (value) => (value === "" ? null : value),
  text.nullish(),
);
const schemas = {
  category: named,
  unit: named,
  supplier: named.extend({
    contact: z.string().nullish(),
    phone: z.string().nullish(),
    email: z.string().nullish(),
    leadDays: z.coerce.number().int().nonnegative().optional(),
    active: z.boolean().optional(),
  }),
  customer: named.extend({
    type: z.nativeEnum(CustomerType).optional(),
    phone: z.string().nullish(),
    creditLimit: z.coerce.number().nonnegative().nullish(),
    defaultTier: z.nativeEnum(PriceTier).optional(),
  }),
  outlet: named.extend({
    code: text,
    type: z.nativeEnum(OutletType),
    province: z.string().nullish(),
    region: z.string().nullish(),
    address: z.string().nullish(),
    hubId: reference,
    franchiseeId: reference,
    active: z.boolean().optional(),
  }),
};
export function masterFields(model: keyof typeof schemas, partial = false) {
  const schema = partial ? schemas[model].partial() : schemas[model];
  return (input: unknown) => schema.strict().parse(input);
}
