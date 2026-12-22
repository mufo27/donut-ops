import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";

export const GET = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    await requirePerm("dispatch.read");
    const doRec = await prisma.dispatchOrder.findUnique({
      where: { id: params.id },
      include: {
        fromHub: true,
        toOutlet: true,
        items: { include: { product: true } },
      },
    });
    if (!doRec) throw new ApiError("NOT_FOUND", "ไม่พบใบส่งสินค้า", 404);
    return ok({
      ...doRec,
      items: doRec.items.map((i) => ({
        ...i,
        qty: num(i.qty),
        qtyReceived: i.qtyReceived != null ? num(i.qtyReceived) : null,
      })),
    });
  },
);
