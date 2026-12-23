import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handler, ok, requirePerm, ApiError } from "@/lib/api";
import { audit } from "@/lib/audit";

export interface CrudConfig {
  model: string;
  permRead: string;
  permWrite?: string;
  permDelete?: string;
  include?: any;
  orderBy?: any;
  toData?: (body: any) => any;
  searchField?: string;
}

export function makeListRoute(cfg: CrudConfig) {
  return handler(async (req: Request) => {
    const user = await requirePerm(cfg.permRead);
    const url = new URL(req.url);
    const q = url.searchParams.get("q");
    const where: any = {};
    if (q && cfg.searchField)
      where[cfg.searchField] = { contains: q, mode: "insensitive" };
    const data = await (prisma as any)[cfg.model].findMany({
      where,
      include: cfg.include,
      orderBy: cfg.orderBy ?? { id: "asc" },
    });
    if (cfg.model === "product" && !user.permissions.includes("cost.read"))
      for (const row of data) delete row.costPrice;
    return ok(data);
  });
}

export function makeCreateRoute(cfg: CrudConfig) {
  return handler(async (req: Request) => {
    const user = await requirePerm(cfg.permWrite ?? cfg.permRead);
    const body = await req.json();
    const data = cfg.toData ? cfg.toData(body) : body;
    const created = await (prisma as any)[cfg.model].create({ data });
    await audit({
      userId: user.id,
      action: "CREATE",
      entity: cfg.model,
      entityId: created.id,
    });
    return ok(created, 201);
  });
}

export function makeGetOneRoute(cfg: CrudConfig) {
  return handler(
    async (_req: Request, { params }: { params: { id: string } }) => {
      const user = await requirePerm(cfg.permRead);
      const item = await (prisma as any)[cfg.model].findUnique({
        where: { id: params.id },
        include: cfg.include,
      });
      if (!item) throw new ApiError("NOT_FOUND", "ไม่พบข้อมูล", 404);
      if (cfg.model === "product" && !user.permissions.includes("cost.read"))
        delete item.costPrice;
      return ok(item);
    },
  );
}

export function makeUpdateRoute(cfg: CrudConfig) {
  return handler(
    async (req: Request, { params }: { params: { id: string } }) => {
      const user = await requirePerm(cfg.permWrite ?? cfg.permRead);
      const body = await req.json();
      const data = cfg.toData ? cfg.toData(body) : body;
      const updated = await (prisma as any)[cfg.model].update({
        where: { id: params.id },
        data,
      });
      await audit({
        userId: user.id,
        action: "UPDATE",
        entity: cfg.model,
        entityId: params.id,
      });
      return ok(updated);
    },
  );
}

export function makeDeleteRoute(cfg: CrudConfig) {
  return handler(
    async (_req: Request, { params }: { params: { id: string } }) => {
      const user = await requirePerm(
        cfg.permDelete ?? cfg.permWrite ?? cfg.permRead,
      );
      await (prisma as any)[cfg.model].delete({ where: { id: params.id } });
      await audit({
        userId: user.id,
        action: "DELETE",
        entity: cfg.model,
        entityId: params.id,
      });
      return NextResponse.json({ data: { deleted: true } });
    },
  );
}
