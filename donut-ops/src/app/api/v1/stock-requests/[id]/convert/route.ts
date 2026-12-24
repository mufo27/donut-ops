import { documentCode } from "@/lib/document";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { audit } from "@/lib/audit";
import { notifyStockRequestResult } from "@/lib/notify";

const schema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string(),
        qtyApproved: z.coerce.number().min(0),
      }),
    )
    .optional(),
});

// hub อนุมัติใบสั่งสินค้า → สร้างใบส่งสินค้า  สถานะ DRAFT เพื่อส่งต่อ
export const POST = handler(
  async (req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("stockrequest.review");
    const body = schema.parse(await req.json().catch(() => ({})));
    const rec = await prisma.stockRequest.findUnique({
      where: { id: params.id },
      include: { items: true },
    });
    if (!rec) throw new ApiError("NOT_FOUND", "ไม่พบใบสั่งสินค้า", 404);
    if (user.scopeOutlets && !user.scopeOutlets.includes(rec.hubId))
      throw new ApiError("OUT_OF_SCOPE", "ไม่มีสิทธิ์จัดการคำขอของศูนย์นี้", 403);
    if (rec.status === "CONVERTED")
      throw new ApiError(
        "IDEMPOTENT_CONFLICT",
        "แปลงเป็นใบส่งไปแล้ว ทำซ้ำไม่ได้",
        409,
      );
    if (rec.status !== "PENDING")
      throw new ApiError("VALIDATION", "อนุมัติได้เฉพาะสถานะรอดำเนินการ", 422);
    // ต้องเป็น hub ที่รับใบสั่งนี้ (global ผ่านได้)

    if (
      body.items &&
      (new Set(body.items.map((i) => i.productId)).size !== body.items.length ||
        body.items.some(
          (i) => !rec.items.some((line) => line.productId === i.productId),
        ))
    )
      throw new ApiError("VALIDATION", "รายการอนุมัติซ้ำหรือไม่ตรงกับใบขอ", 422);
    const approved = (it: { productId: string; qty: any }) => {
      const a = body.items?.find(
        (x) => x.productId === it.productId,
      )?.qtyApproved;
      return a != null ? a : num(it.qty);
    };
    const doItems = rec.items
      .map((it) => ({
        productId: it.productId,
        qty: approved({ productId: it.productId, qty: it.qty }),
      }))
      .filter((x) => x.qty > 0);
    if (!doItems.length)
      throw new ApiError("VALIDATION", "จำนวนอนุมัติต้องมากกว่า 0");

    const created = await prisma.$transaction(async (tx) => {
      const claimed = await tx.stockRequest.updateMany({
        where: { id: rec.id, status: "PENDING" },
        data: { status: "CONVERTED" },
      });
      if (!claimed.count)
        throw new ApiError("IDEMPOTENT_CONFLICT", "เอกสารถูกดำเนินการแล้ว", 409);
      const doRec = await tx.dispatchOrder.create({
        data: {
          code: await documentCode("DO", tx),
          fromHubId: rec.hubId,
          toOutletId: rec.outletId,
          status: "DRAFT",
          note: `แปลงจาก ${rec.code}`,
          createdBy: user.id,
          items: { create: doItems },
        },
      });
      for (const it of rec.items) {
        await tx.stockRequestItem.update({
          where: { id: it.id },
          data: {
            qtyApproved: approved({ productId: it.productId, qty: it.qty }),
          },
        });
      }
      await tx.stockRequest.update({
        where: { id: rec.id },
        data: {
          status: "CONVERTED",
          handledAt: new Date(),
          handledBy: user.id,
          convertedDoId: doRec.id,
        },
      });
      return doRec;
    });
    const hub = await prisma.outlet.findUnique({
      where: { id: rec.hubId },
      select: { name: true },
    });
    await audit({
      userId: user.id,
      action: "CONVERT",
      entity: "stockRequest",
      entityId: rec.code,
      meta: { do: created.code },
    });
    await notifyStockRequestResult({
      code: rec.code,
      outletId: rec.outletId,
      hubName: hub?.name,
      status: "CONVERTED",
      dispatchCode: created.code,
    });
    return ok(
      {
        status: "CONVERTED",
        dispatchOrderId: created.id,
        dispatchCode: created.code,
      },
      201,
    );
  },
);
