import { z } from "zod";
const fields = z.object({
  name: z.string().trim().min(1),
  contact: z.string().nullish(),
  email: z.string().nullish(),
  phone: z.string().nullish(),
  province: z.string().nullish(),
  royaltyPct: z.coerce.number().min(0).max(100).optional(),
  creditLimit: z.coerce.number().min(0).optional(),
  contractEnd: z.preprocess(
    (v) => (v === "" ? null : v),
    z.coerce.date().nullish(),
  ),
  active: z.boolean().optional(),
});
export const franchiseConfig = {
  toData: (v: unknown) => fields.parse(v),
  model: "franchisee" as const,
  permRead: "franchise.read",
  permWrite: "franchise.write",
  permDelete: "franchise.write",
  searchField: "name",
  include: { outlets: { select: { id: true, name: true, type: true } } },
  orderBy: { name: "asc" as const },
};
