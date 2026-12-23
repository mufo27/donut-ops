import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";

export const GET = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("dispatch.read");
    const doRec = await prisma.dispatchOrder.findUnique({
      where: { id: params.id },
      include: {
        fromHub: true,
        toOutlet: true,
        items: {
          include: { product: { select: { name: true, sku: true, id: true } } },
        },
      },
    });
    if (!doRec) throw new ApiError("NOT_FOUND", "ไม่พบใบส่งสินค้า", 404);
    const ids = user.scopeOutlets;
    if (
      ids &&
      !ids.includes(doRec.fromHubId) &&
      !ids.includes(doRec.toOutletId)
    )
      throw new ApiError("OUT_OF_SCOPE", "ไม่มีสิทธิ์ดูใบจัดส่งนี้", 403);
    return ok({
      ...doRec,
      items: doRec.items.map((i) => ({
        ...i,
        lotAllocations: user.permissions.includes("cost.read")
          ? i.lotAllocations
          : undefined,
        qty: num(i.qty),
        qtyReceived: i.qtyReceived != null ? num(i.qtyReceived) : null,
      })),
    });
  },
);
