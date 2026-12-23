import { z } from "zod";
import { makeUpdateRoute, makeDeleteRoute } from "@/lib/crud";

const patchSchema = z.object({
  sku: z.string().min(1).optional(),
  barcode: z.string().min(1).optional().nullable(),
  name: z.string().min(1).optional(),
  categoryId: z.string().min(1).optional(),
  costPrice: z.coerce.number().min(0).optional(),
  retailPrice: z.coerce.number().positive().optional(),
  wholesalePrice: z.coerce.number().positive().optional(),
  packSize: z.coerce.number().int().min(1).optional(),
  shelfLifeDays: z.coerce.number().int().min(1).optional(),
  image: z.string().optional().nullable(),
  active: z.boolean().optional(),
});

const cfg = {
  model: "product" as const,
  permRead: "master.read",
  permWrite: "master.write",
  permDelete: "master.delete",
  toData: (body: any) => patchSchema.parse(body),
};
export const PUT = makeUpdateRoute(cfg);
export const DELETE = makeDeleteRoute(cfg);
