import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { receiveOrder } from "@/lib/dispatch";
import { audit } from "@/lib/audit";
import { assertScope } from "@/lib/scope";
import { notifyDispatchVariance } from "@/lib/notify";

const schema = z.object({
  items: z.array(
    z.object({ productId: z.string(), qtyReceived: z.coerce.number().min(0) }),
  ),
});

export const POST = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("dispatch.receive");
    const { items } = schema.parse(await req.json());
    const doRec = await prisma.dispatchOrder.findUnique({
      where: { id: params.id },
      include: { items: true },
    });
    if (!doRec) throw new ApiError("NOT_FOUND", "ไม่พบใบส่งสินค้า", 404);
    assertScope(user, doRec.toOutletId);
    if (doRec.status !== "DISPATCHED")
      throw new ApiError(
        "IDEMPOTENT_CONFLICT",
        "ต้องส่งสินค้าก่อนตรวจรับ (ตรวจรับซ้ำไม่ได้)",
        409,
      );

    const received = new Map(
      items.map((item) => [item.productId, item.qtyReceived]),
    );
    if (
      received.size !== items.length ||
      received.size !== doRec.items.length ||
      doRec.items.some((i) => !received.has(i.productId))
    )
      throw new ApiError(
        "VALIDATION",
        "กรุณาระบุยอดรับของทุกสินค้าอย่างละหนึ่งครั้ง หากไม่ได้รับให้ระบุ 0",
        422,
      );
    const merged = doRec.items.map((i) => ({
      ...i,
      qtyReceived: received.get(i.productId)!,
    }));
    const { variance } = await prisma.$transaction((tx) =>
      receiveOrder(tx, { ...doRec, items: merged }, user.id),
    );
    await audit({
      userId: user.id,
      action: "RECEIVE",
      entity: "dispatchOrder",
      entityId: doRec.code,
      meta: { outletId: doRec.toOutletId },
    });
    if (variance.length > 0) {
      const toOutlet = await prisma.outlet.findUnique({
        where: { id: doRec.toOutletId },
        select: { name: true },
      });
      const totalShort = variance.reduce(
        (sum, v) => sum + Math.abs(Number(v.diff ?? 0)),
        0,
      );
      await notifyDispatchVariance({
        code: doRec.code,
        fromHubId: doRec.fromHubId,
        toOutletId: doRec.toOutletId,
        toOutletName: toOutlet?.name,
        itemCount: variance.length,
        totalShort,
      });
    }
    return ok({ status: "RECEIVED", variance });
  },
);
