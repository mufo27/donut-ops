import { Prisma, PrismaClient } from "@prisma/client";
import { num, ApiError } from "@/lib/api";
import {
  bumpStock,
  type StockKey,
  type MovementRef,
  type LotAllocation,
} from "@/lib/stock";

type Tx = Prisma.TransactionClient;
type Client = PrismaClient | Tx;

// เลือก lot แบบ FEFO (หมดอายุก่อนออกก่อน) — ข้าม lot หมดอายุแล้ว
// ไม่พอจาก lot ใช้ได้: ถ้ามีของแต่อยู่ใน lot หมดอายุทั้งหมด → LOT_EXPIRED, ไม่งั้น INSUFFICIENT_STOCK
export async function pickFefo(
  c: Client,
  k: StockKey,
  qty: number,
): Promise<LotAllocation[]> {
  if (qty <= 0) throw new ApiError("VALIDATION", "จำนวนต้องมากกว่า 0", 422);
  const now = new Date();
  const lots = await c.stockLot.findMany({
    where: { outletId: k.outletId, productId: k.productId, qty: { gt: 0 } },
    orderBy: [{ expiryDate: "asc" }, { receivedAt: "asc" }],
  });
  const usable = lots.filter((l) => l.expiryDate > now);
  const totalUsable = usable.reduce((s, l) => s + num(l.qty), 0);
  if (totalUsable + 0.0001 < qty) {
    const totalAll = lots.reduce((s, l) => s + num(l.qty), 0);
    if (totalAll + 0.0001 >= qty && totalUsable < qty)
      throw new ApiError(
        "LOT_EXPIRED",
        "สินค้าคงเหลืออยู่ในล็อตที่หมดอายุแล้ว ไม่สามารถจ่ายออกได้",
        422,
      );
    throw new ApiError(
      "INSUFFICIENT_STOCK",
      `สต๊อกไม่พอ (ใช้ได้ ${totalUsable} ต้องการ ${qty})`,
      400,
    );
  }
  const allocations: LotAllocation[] = [];
  let remaining = qty;
  for (const l of usable) {
    if (remaining <= 0.0001) break;
    const take = Math.min(num(l.qty), remaining);
    allocations.push({
      lotId: l.id,
      lotCode: l.lotCode,
      expiryDate: l.expiryDate.toISOString(),
      qty: take,
      unitCost: num(l.unitCost),
    });
    remaining -= take;
  }
  return allocations;
}

// จ่ายออกแบบ FEFO: หักทีละ lot ด้วย conditional update กัน race + ยอดรวม + movement
export async function consumeFefo(
  c: Client,
  k: StockKey,
  qty: number,
  mv: MovementRef,
): Promise<LotAllocation[]> {
  const allocations = await pickFefo(c, k, qty);
  for (const a of allocations) {
    const updated = await c.stockLot.updateMany({
      where: { id: a.lotId, qty: { gte: a.qty } },
      data: { qty: { decrement: a.qty } },
    });
    if (updated.count === 0)
      throw new ApiError(
        "INSUFFICIENT_STOCK",
        `ล็อต ${a.lotCode} ถูกใช้ไปพร้อมกัน ไม่พอจ่ายออก`,
        409,
      );
    await c.stockMovement.create({
      data: {
        outletId: k.outletId,
        productId: k.productId,
        lotId: a.lotId,
        qty: a.qty,
        type: mv.type,
        refType: mv.refType,
        refId: mv.refId,
        userId: mv.userId,
        note: mv.note,
      },
    });
  }
  await bumpStock(c, k, -qty);
  return allocations;
}

// ต้นทุนรวมของ allocation (COGS ตาม lot จริง)
export function allocationCost(allocations: LotAllocation[]): number {
  return allocations.reduce((s, a) => s + a.qty * a.unitCost, 0);
}
