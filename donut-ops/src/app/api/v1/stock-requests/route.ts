import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { assertScope } from "@/lib/scope";
import { notifyStockRequestCreated } from "@/lib/notify";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("stockrequest.read");
  const url = new URL(req.url);
  const status = url.searchParams.get("status") || undefined;
  const outletId = url.searchParams.get("outletId") || undefined;
  if (outletId) assertScope(user, outletId);
  const rows = await prisma.stockRequest.findMany({
    where: status ? { status: status as any } : {},
    include: {
      outlet: { select: { name: true } },
      hub: { select: { name: true } },
      creator: { select: { name: true } },
      handler: { select: { name: true } },
      items: { include: { product: { select: { name: true, sku: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  // scope: เห็นคำขอของสาขาที่ตัวเองดูแล หรือคำขอที่ส่งเข้า hub ที่ตัวเองดูแล
  let scoped = user.scopeOutlets
    ? rows.filter(
      (r) =>
        user.scopeOutlets!.includes(r.outletId) ||
        user.scopeOutlets!.includes(r.hubId),
    )
    : rows;
  // location: เฉพาะคำขอของสาขาที่เลือก หรือที่ส่งเข้าศูนย์ฯ ที่เลือก
  if (outletId)
    scoped = scoped.filter(
      (r) => r.outletId === outletId || r.hubId === outletId,
    );
  const doIds = scoped.map((r) => r.convertedDoId).filter(Boolean) as string[];
  const doCodes: Record<string, string> = {};
  if (doIds.length) {
    const dos = await prisma.dispatchOrder.findMany({
      where: { id: { in: doIds } },
      select: { id: true, code: true },
    });
    for (const d of dos) doCodes[d.id] = d.code;
  }
  return ok(
    scoped.map((r) => ({
      id: r.id,
      code: r.code,
      outletId: r.outletId,
      outlet: r.outlet?.name,
      hubId: r.hubId,
      hub: r.hub?.name,
      status: r.status,
      note: r.note,
      needByDate: r.needByDate?.toISOString() ?? null,
      itemCount: r.items.length,
      qty: r.items.reduce((s, i) => s + num(i.qty), 0),
      createdAt: r.createdAt.toISOString(),
      createdBy: r.creator?.name ?? null,
      handledBy: r.handler?.name ?? null,
      handledAt: r.handledAt?.toISOString() ?? null,
      dispatchCode: r.convertedDoId ? (doCodes[r.convertedDoId] ?? null) : null,
      items: r.items.map((i) => ({
        productId: i.productId,
        name: i.product?.name,
        sku: i.product?.sku,
        qty: num(i.qty),
        qtyApproved: i.qtyApproved != null ? num(i.qtyApproved) : null,
      })),
    })),
  );
});

const schema = z.object({
  outletId: z.string().optional(),
  needByDate: z.string().optional(),
  note: z.string().optional(),
  items: z
    .array(
      z.object({ productId: z.string(), qty: z.coerce.number().positive() }),
    )
    .min(1),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("stockrequest.write");
  const body = schema.parse(await req.json());

  // สาขาที่ขอ: scoped role ต้องเป็นร้านตัวเอง; global ใช้ที่ส่งมา (ต้องมี)
  let outletId = body.outletId;
  if (user.scopeOutlets) {
    if (!outletId) outletId = user.outletId ?? user.scopeOutlets[0];
    if (!outletId || !user.scopeOutlets.includes(outletId))
      throw new ApiError("OUT_OF_SCOPE", "ไม่มีสิทธิ์สั่งสินค้าในนามสาขานี้", 403);
  }
  if (!outletId) throw new ApiError("VALIDATION", "ต้องระบุสาขาที่สั่ง");

  const outlet = await prisma.outlet.findUnique({ where: { id: outletId } });
  if (!outlet) throw new ApiError("NOT_FOUND", "ไม่พบสาขา", 404);
  if (!outlet.hubId) throw new ApiError("VALIDATION", "สาขานี้ยังไม่ได้ผูกศูนย์กระจายสินค้า");
  const hubId = outlet.hubId;

  const seq = (await prisma.stockRequest.count()) + 1;
  const rec = await prisma.stockRequest.create({
    data: {
      code: `SR-${String(seq).padStart(5, "0")}`,
      outletId,
      hubId,
      note: body.note,
      needByDate: body.needByDate ? new Date(body.needByDate) : null,
      createdBy: user.id,
      items: { create: body.items },
    },
  });
  await audit({
    userId: user.id,
    action: "CREATE",
    entity: "stockRequest",
    entityId: rec.code,
  });
  await notifyStockRequestCreated(
    rec.code,
    outlet.name,
    hubId,
    body.items.reduce((a, i) => a + i.qty, 0),
  );
  return ok({ id: rec.id, code: rec.code, status: rec.status }, 201);
});
