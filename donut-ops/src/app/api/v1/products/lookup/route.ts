import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";

// ค้นหาสินค้าด้วย barcode (POS / รับเข้า)
export const GET = handler(async (req: Request) => {
  const user = await requirePerm("master.read");
  const url = new URL(req.url);
  const barcode = (url.searchParams.get("barcode") ?? "").trim();
  if (!barcode) throw new ApiError("VALIDATION", "ต้องระบุ barcode", 422);
  const p = await prisma.product.findUnique({
    where: { barcode },
    include: { category: true },
  });
  if (!p || !p.active)
    throw new ApiError("NOT_FOUND", "ไม่พบสินค้าจาก barcode นี้", 404);
  return ok({
    id: p.id,
    sku: p.sku,
    barcode: p.barcode,
    name: p.name,
    categoryId: p.categoryId,
    category: p.category?.name,
    costPrice: user.permissions.includes("cost.read")
      ? num(p.costPrice)
      : undefined,
    retailPrice: num(p.retailPrice),
    wholesalePrice: num(p.wholesalePrice),
    packSize: p.packSize,
    shelfLifeDays: p.shelfLifeDays,
  });
});
