import { z } from "zod";
import { makeListRoute, makeCreateRoute } from "@/lib/crud";

const productSchema = z
  .object({
    sku: z.string().min(1),
    barcode: z.string().min(1).optional().nullable(),
    name: z.string().min(1),
    categoryId: z.string().min(1),
    costPrice: z.coerce.number().min(0).default(0),
    retailPrice: z.coerce.number().positive(),
    wholesalePrice: z.coerce.number().positive(),
    packSize: z.coerce.number().int().min(1).default(1),
    shelfLifeDays: z.coerce.number().int().min(1).default(30),
    image: z.string().optional().nullable(),
    active: z.boolean().default(true),
  })
  .refine((d) => d.wholesalePrice < d.retailPrice, {
    message: "ราคาขายส่งต้องต่ำกว่าราคาขายปลีก",
    path: ["wholesalePrice"],
  });

const cfg = {
  model: "product" as const,
  permRead: "master.read",
  permWrite: "master.write",
  permDelete: "master.delete",
  searchField: "name",
  include: { category: true },
  orderBy: { sku: "asc" as const },
  toData: (body: any) => productSchema.parse(body),
};
export const GET = makeListRoute(cfg);
export const POST = makeCreateRoute(cfg);
