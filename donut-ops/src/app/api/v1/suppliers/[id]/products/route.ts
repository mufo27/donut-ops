import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { audit } from "@/lib/audit";

// ราคาซื้อต่อสินค้าของซัพพลายเออร์รายนี้
export const GET = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    await requirePerm("master.read");
    await requirePerm("cost.read");
    const supplier = await prisma.supplier.findUnique({
      where: { id: params.id },
    });
    if (!supplier) throw new ApiError("NOT_FOUND", "ไม่พบซัพพลายเออร์", 404);
    const rows = await prisma.supplierProduct.findMany({
      where: { supplierId: params.id },
      include: {
        product: { select: { name: true, sku: true, packSize: true } },
      },
      orderBy: { product: { sku: "asc" } },
    });
    return ok(
      rows.map((r) => ({
        id: r.id,
        productId: r.productId,
        name: r.product?.name,
        sku: r.product?.sku,
        unitCost: num(r.unitCost),
        packSize: r.packSize ?? r.product?.packSize ?? 1,
        active: r.active,
      })),
    );
  },
);

const schema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string(),
        unitCost: z.coerce.number().min(0),
        packSize: z.coerce.number().int().min(1).optional().nullable(),
        active: z.boolean().default(true),
      }),
    )
    .min(1),
});

// upsert ราคาซื้อเป็นชุด
export const PUT = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("master.write");
    const body = schema.parse(await req.json());
    const supplier = await prisma.supplier.findUnique({
      where: { id: params.id },
    });
    if (!supplier) throw new ApiError("NOT_FOUND", "ไม่พบซัพพลายเออร์", 404);
    await prisma.$transaction(async (tx) => {
      for (const it of body.items) {
        await tx.supplierProduct.upsert({
          where: {
            supplierId_productId: {
              supplierId: params.id,
              productId: it.productId,
            },
          },
          create: {
            supplierId: params.id,
            productId: it.productId,
            unitCost: it.unitCost,
            packSize: it.packSize ?? null,
            active: it.active,
          },
          update: {
            unitCost: it.unitCost,
            packSize: it.packSize ?? null,
            active: it.active,
          },
        });
      }
    });
    await audit({
      userId: user.id,
      action: "SET_SUPPLIER_PRICES",
      entity: "supplier",
      entityId: params.id,
      meta: { items: body.items.length },
    });
    return ok({ updated: body.items.length });
  },
);
