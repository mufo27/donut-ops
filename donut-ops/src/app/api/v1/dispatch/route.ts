import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, num, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";
import { outletFilter } from "@/lib/scope";

export const GET = handler(async (req: Request) => {
  const user = await requirePerm("dispatch.read");
  const url = new URL(req.url);
  const status = url.searchParams.get("status") || undefined;
  const rows = await prisma.dispatchOrder.findMany({
    where: status ? { status: status as any } : {},
    include: {
      fromHub: { select: { name: true } },
      toOutlet: { select: { name: true } },
      creator: { select: { name: true } },
      dispatcher: { select: { name: true } },
      receiver: { select: { name: true } },
      items: { include: { product: { select: { name: true, sku: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  // scope: scoped roles only see DO involving their outlets
  const scoped = user.scopeOutlets
    ? rows.filter(
        (r) =>
          user.scopeOutlets!.includes(r.fromHubId) ||
          user.scopeOutlets!.includes(r.toOutletId),
      )
    : rows;
  return ok(
    scoped.map((r) => ({
      id: r.id,
      code: r.code,
      fromHub: r.fromHub?.name,
      toOutlet: r.toOutlet?.name,
      toOutletId: r.toOutletId,
      fromHubId: r.fromHubId,
      status: r.status,
      note: r.note,
      itemCount: r.items.length,
      qty: r.items.reduce((s, i) => s + num(i.qty), 0),
      qtyReceived: r.items.reduce((s, i) => s + num(i.qtyReceived), 0),
      createdAt: r.createdAt.toISOString(),
      dispatchedAt: r.dispatchedAt?.toISOString() ?? null,
      receivedAt: r.receivedAt?.toISOString() ?? null,
      createdBy: r.creator?.name ?? null,
      dispatchedBy: r.dispatcher?.name ?? null,
      receivedBy: r.receiver?.name ?? null,
      items: r.items.map((i) => ({
        productId: i.productId,
        name: i.product?.name,
        sku: i.product?.sku,
        qty: num(i.qty),
        qtyReceived: i.qtyReceived != null ? num(i.qtyReceived) : null,
      })),
    })),
  );
});

const schema = z.object({
  fromHubId: z.string(),
  toOutletId: z.string(),
  note: z.string().optional(),
  items: z
    .array(
      z.object({ productId: z.string(), qty: z.coerce.number().positive() }),
    )
    .min(1),
});

export const POST = handler(async (req: Request) => {
  const user = await requirePerm("dispatch.write");
  const body = schema.parse(await req.json());
  // scope: global ผ่าน · hub ต้องส่งจาก hub ที่ตัวเองดูแล · manager ต้องส่งไปสาขาในโซนที่ตัวเองดูแล
  if (user.scopeOutlets) {
    const hubIn = user.scopeOutlets.includes(body.fromHubId);
    const destIn = user.scopeOutlets.includes(body.toOutletId);
    if (user.roleName === "HUB_PRODUCTION" && !hubIn)
      throw new ApiError("OUT_OF_SCOPE", "ส่งได้เฉพาะจากศูนย์ผลิตของคุณ", 403);
    if (user.roleName === "NETWORK_MANAGER" && !destIn)
      throw new ApiError("OUT_OF_SCOPE", "ส่งได้เฉพาะสาขาในโซนที่คุณดูแล", 403);
    if (
      user.roleName !== "HUB_PRODUCTION" &&
      user.roleName !== "NETWORK_MANAGER" &&
      !hubIn &&
      !destIn
    )
      throw new ApiError("OUT_OF_SCOPE", "ไม่มีสิทธิ์ส่งของระหว่างสาขานี้", 403);
  }
  const seq = (await prisma.dispatchOrder.count()) + 1;
  const doRec = await prisma.dispatchOrder.create({
    data: {
      code: `DO-${String(seq).padStart(5, "0")}`,
      fromHubId: body.fromHubId,
      toOutletId: body.toOutletId,
      note: body.note,
      createdBy: user.id,
      items: { create: body.items },
    },
  });
  await audit({
    userId: user.id,
    action: "CREATE",
    entity: "dispatchOrder",
    entityId: doRec.id,
  });
  return ok(doRec, 201);
});
