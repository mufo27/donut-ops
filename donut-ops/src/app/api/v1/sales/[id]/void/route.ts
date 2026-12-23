import { z } from "zod";
import { lockShift } from "@/lib/shift";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError, num } from "@/lib/api";
import { restoreAllocations, addLot, type LotAllocation } from "@/lib/stock";
import { assertScope } from "@/lib/scope";
import { audit } from "@/lib/audit";

export const POST = handler(
  async (_req: Request, { params }: { params: { id: string } }) => {
    const user = await requirePerm("sales.void");
    const order = await prisma.saleOrder.findUnique({
      where: { id: params.id },
      include: { items: { include: { product: true } } },
    });
    if (!order) throw new ApiError("NOT_FOUND", "ไม่พบออเดอร์", 404);
    assertScope(user, order.outletId);
    if (user.roleName === "CASHIER" && order.cashierId !== user.id)
      throw new ApiError("FORBIDDEN", "ยกเลิกได้เฉพาะบิลของตนเอง", 403);
    if (!order.shiftId && user.roleName !== "HQ_ADMIN")
      throw new ApiError("SHIFT_CLOSED", "ยกเลิกได้เฉพาะบิลในกะที่เปิดอยู่", 409);
    if (
      order.orderType === "WHOLESALE" &&
      !user.permissions.includes("wholesale.write")
    )
      throw new ApiError("FORBIDDEN", "ไม่มีสิทธิ์ยกเลิกบิลขายส่ง", 403);
    const { reason } = z
      .object({ reason: z.string().trim().min(1).max(500) })
      .parse(await _req.json().catch(() => ({})));
    if (order.status === "VOID")
      throw new ApiError("IDEMPOTENT_CONFLICT", "ยกเลิกแล้ว ยกเลิกซ้ำไม่ได้", 409);
    await prisma.$transaction(async (tx) => {
      if (order.shiftId) await lockShift(tx, order.shiftId);
      const claimed = await tx.saleOrder.updateMany({
        where: { id: order.id, status: "PAID" },
        data: { status: "VOID" },
      });
      if (!claimed.count)
        throw new ApiError("IDEMPOTENT_CONFLICT", "เอกสารถูกดำเนินการแล้ว", 409);
      for (const it of order.items) {
        const mv = {
          type: "IN" as const,
          refType: "VOID",
          refId: order.code,
          userId: user.id,
          note: reason,
        };
        const allocations: LotAllocation[] = Array.isArray(it.lotAllocations)
          ? (it.lotAllocations as any)
          : [];
        if (allocations.length) {
          // คืนเข้า lot เดิมที่ตัดไป
          await restoreAllocations(
            tx,
            { outletId: order.outletId, productId: it.productId },
            allocations,
            mv,
          );
        } else {
          // บิลเก่าไม่มี allocation (เช่น ประวัติใน seed) → คืนเป็น lot ปรับปรุง
          const shelf = it.product?.shelfLifeDays ?? 30;
          await addLot(
            tx,
            {
              outletId: order.outletId,
              productId: it.productId,
              lotCode: `VOID-${order.code}`,
              expiryDate: new Date(Date.now() + shelf * 86400000),
              qty: num(it.qty),
              unitCost: num(it.product?.costPrice),
              sourceType: "ADJUST",
              sourceId: order.id,
            },
            mv,
          );
        }
      }
      await tx.saleOrder.update({
        where: { id: order.id },
        data: { status: "VOID" },
      });
    });
    await audit({
      userId: user.id,
      action: "VOID",
      entity: "saleOrder",
      entityId: order.code,
      meta: { outletId: order.outletId, reason },
    });
    return ok({ voided: true });
  },
);
