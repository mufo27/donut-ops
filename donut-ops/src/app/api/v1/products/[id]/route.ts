import { z } from "zod";
import { makeDeleteRoute } from "@/lib/crud";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { audit } from "@/lib/audit";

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

export const PUT = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("master.write");
    const data = patchSchema.parse(await req.json());
    if (data.retailPrice !== undefined || data.wholesalePrice !== undefined) {
      const existing = await prisma.product.findUnique({
        where: { id: params.id },
        select: { retailPrice: true, wholesalePrice: true },
      });
      if (!existing) throw new ApiError("NOT_FOUND", "ไม่พบสินค้า", 404);
      const nextRetail = data.retailPrice ?? num(existing.retailPrice);
      const nextWholesale = data.wholesalePrice ?? num(existing.wholesalePrice);
      if (nextWholesale >= nextRetail) {
        throw new ApiError(
          "VALIDATION",
          "ราคาขายส่งต้องต่ำกว่าราคาขายปลีก",
          400,
        );
      }
    }
    const updated = await prisma.product.update({
      where: { id: params.id },
      data,
    });
    await audit({
      userId: user.id,
      action: "UPDATE",
      entity: "product",
      entityId: params.id,
    });
    return ok(updated);
  },
);
export const DELETE = makeDeleteRoute(cfg);
