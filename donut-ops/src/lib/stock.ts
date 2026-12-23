import { Prisma, PrismaClient } from "@prisma/client";
import { num, ApiError } from "@/lib/api";

type Tx = Prisma.TransactionClient;
type Client = PrismaClient | Tx;

export type StockKey = { outletId: string; productId: string };

export type MovementRef = {
  type: "IN" | "OUT" | "ADJUST" | "WASTE" | "TRANSFER_OUT" | "TRANSFER_IN";
  refType?: string;
  refId?: string;
  userId: string;
  note?: string;
};

// ผลการหยิบสินค้าจาก lot (FEFO) — ใช้ย้าย lot เดิมไปสาขา / คืน lot เดิมตอน VOID
export type LotAllocation = {
  lotId: string;
  lotCode: string;
  expiryDate: string; // ISO
  qty: number;
  unitCost: number;
};

// ยอดรวม Stock ต้องเปลี่ยนคู่กับ StockLot เสมอ (invariant: Stock.qty = ผลรวม lot)
// เรียกภายใน tx เดียวกับการแตะ lot เท่านั้น
export async function bumpStock(c: Client, k: StockKey, delta: number) {
  const { outletId, productId } = k;
  if (delta >= 0) {
    return c.stock.upsert({
      where: { outletId_productId: { outletId, productId } },
      create: { outletId, productId, qty: delta },
      update: { qty: { increment: delta } },
    });
  }
  const result = await c.stock.updateMany({
    where: { outletId, productId, qty: { gte: -delta } },
    data: { qty: { decrement: -delta } },
  });
  if (!result.count)
    throw new ApiError(
      "INSUFFICIENT_STOCK",
      "ยอดรวมไม่พอ กรุณาตรวจสอบยอดรายล็อต",
      409,
    );
  return getStock(c, k);
}

async function move(
  c: Client,
  k: StockKey,
  lotId: string | null,
  qty: number,
  mv: MovementRef,
) {
  await c.stockMovement.create({
    data: {
      outletId: k.outletId,
      productId: k.productId,
      lotId,
      qty: Math.abs(qty),
      type: mv.type,
      refType: mv.refType,
      refId: mv.refId,
      userId: mv.userId,
      note: mv.note,
    },
  });
}

// รับเข้า lot (PO / ตรวจรับโอนย้าย) — lotCode ซ้ำที่ outlet เดียว = เพิ่มจำนวนใน lot เดิม
export async function addLot(
  c: Client,
  lot: {
    outletId: string;
    productId: string;
    lotCode: string;
    expiryDate: Date;
    qty: number;
    unitCost: number;
    sourceType: "PO" | "TRANSFER" | "ADJUST";
    sourceId?: string;
  },
  mv: MovementRef,
) {
  if (lot.qty <= 0) throw new ApiError("VALIDATION", "จำนวนต้องมากกว่า 0", 422);
  const existing = await c.stockLot.findUnique({
    where: {
      outletId_productId_lotCode: {
        outletId: lot.outletId,
        productId: lot.productId,
        lotCode: lot.lotCode,
      },
    },
  });
  let rec;
  if (existing) {
    if (
      existing.expiryDate.getTime() !== lot.expiryDate.getTime() ||
      !existing.unitCost.equals(lot.unitCost)
    ) {
      throw new ApiError(
        "LOT_CONFLICT",
        "รหัสล็อตเดิมมีวันหมดอายุหรือต้นทุนต่างกัน กรุณาตรวจสอบก่อนรับเข้า",
        409,
      );
    }
    rec = await c.stockLot.update({
      where: { id: existing.id },
      data: { qty: { increment: lot.qty } },
    });
  } else {
    rec = await c.stockLot.create({
      data: {
        outletId: lot.outletId,
        productId: lot.productId,
        lotCode: lot.lotCode,
        expiryDate: lot.expiryDate,
        qty: lot.qty,
        unitCost: lot.unitCost,
        sourceType: lot.sourceType,
        sourceId: lot.sourceId ?? null,
      },
    });
  }
  await bumpStock(c, lot, lot.qty);
  await move(c, lot, rec.id, lot.qty, mv);
  return rec;
}

// หักจาก lot ที่ระบุ (waste ระบุ lot) — กัน race ด้วย conditional update
export async function consumeLot(
  c: Client,
  k: StockKey & { lotId: string },
  qty: number,
  mv: MovementRef,
) {
  if (qty <= 0) throw new ApiError("VALIDATION", "จำนวนต้องมากกว่า 0", 422);
  const lot = await c.stockLot.findFirst({
    where: { id: k.lotId, outletId: k.outletId, productId: k.productId },
  });
  if (!lot) throw new ApiError("NOT_FOUND", "ไม่พบล็อตสินค้า", 404);
  const updated = await c.stockLot.updateMany({
    where: { id: k.lotId, qty: { gte: qty } },
    data: { qty: { decrement: qty } },
  });
  if (updated.count === 0)
    throw new ApiError(
      "INSUFFICIENT_STOCK",
      `ล็อต ${lot.lotCode} เหลือ ${num(lot.qty)} ไม่พอตัด ${qty}`,
      400,
    );
  await bumpStock(c, k, -qty);
  await move(c, k, k.lotId, qty, mv);
  return { lotId: lot.id, lotCode: lot.lotCode, unitCost: num(lot.unitCost) };
}

// คืนเข้า lot เดิมตาม allocation (VOID ขาย) — lot ต้องยังอยู่ที่ outlet เดิม
export async function restoreAllocations(
  c: Client,
  k: StockKey,
  allocations: LotAllocation[],
  mv: MovementRef,
) {
  for (const a of allocations) {
    const lot = await c.stockLot.findFirst({
      where: { id: a.lotId, outletId: k.outletId, productId: k.productId },
    });
    if (!lot)
      throw new ApiError("NOT_FOUND", `ไม่พบล็อต ${a.lotCode} สำหรับคืนสต๊อก`, 404);
    await c.stockLot.update({
      where: { id: a.lotId },
      data: { qty: { increment: a.qty } },
    });
    await bumpStock(c, k, a.qty);
    await move(c, k, a.lotId, a.qty, mv);
  }
}

// ปรับปรุงสต๊อก (ระบุ lot, delta บวก/ลบ)
export async function adjustLot(
  c: Client,
  k: StockKey & { lotId: string },
  delta: number,
  mv: MovementRef,
) {
  if (delta === 0) throw new ApiError("VALIDATION", "จำนวนปรับต้องไม่เป็น 0", 422);
  const lot = await c.stockLot.findFirst({
    where: { id: k.lotId, outletId: k.outletId, productId: k.productId },
  });
  if (!lot) throw new ApiError("NOT_FOUND", "ไม่พบล็อตสินค้า", 404);
  if (delta < 0) {
    const updated = await c.stockLot.updateMany({
      where: { id: k.lotId, qty: { gte: Math.abs(delta) } },
      data: { qty: { decrement: Math.abs(delta) } },
    });
    if (updated.count === 0)
      throw new ApiError(
        "INSUFFICIENT_STOCK",
        `ล็อต ${lot.lotCode} เหลือ ${num(lot.qty)} ปรับลด ${Math.abs(delta)} ไม่ได้`,
        422,
      );
  } else {
    await c.stockLot.update({
      where: { id: k.lotId },
      data: { qty: { increment: delta } },
    });
  }
  await bumpStock(c, k, delta);
  await move(c, k, k.lotId, delta, { ...mv, type: "ADJUST" });
}

export async function getStock(c: Client, k: StockKey) {
  return c.stock.findUnique({
    where: {
      outletId_productId: { outletId: k.outletId, productId: k.productId },
    },
  });
}
