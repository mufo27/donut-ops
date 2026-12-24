import { z } from "zod";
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
  toData: (body: unknown) => unknown;
  searchField?: string;
}

export function makeListRoute(cfg: CrudConfig) {
  return handler(async (req: Request) => {
    const user = await requirePerm(cfg.permRead);
    const url = new URL(req.url);
    const params = url.searchParams;
    const paged = params.has("page");
    const page = z.coerce
      .number()
      .int()
      .min(1)
      .max(1000000)
      .parse(params.get("page") ?? 1);
    const q = params.get("q")?.trim();
    const fields = [
      "name",
      ...(cfg.model === "product"
        ? ["sku", "barcode"]
        : cfg.model === "outlet"
          ? ["code", "province"]
          : []),
    ];
    const where: any = q
      ? {
          OR: fields.map((k) => ({
            [k]: { contains: q, mode: "insensitive" },
          })),
        }
      : {};
    if (cfg.model === "outlet" && user.scopeOutlets)
      where.id = { in: user.scopeOutlets };
    const sort = params.get("sort") ?? "name";
    if (!fields.includes(sort))
      throw new ApiError("VALIDATION", "ไม่รองรับการเรียงคอลัมน์นี้");
    const exporting = params.get("export") === "csv";
    if (exporting && !user.permissions.includes("report.export"))
      throw new ApiError("FORBIDDEN", "ไม่มีสิทธิ์ส่งออก", 403);
    const size = 20;
    const data = await (prisma as any)[cfg.model].findMany({
      where,
      include: cfg.include,
      ...(paged && !exporting ? { skip: (page - 1) * size, take: size } : {}),
      orderBy:
        paged || exporting
          ? [
              { [sort]: params.get("dir") === "desc" ? "desc" : "asc" },
              { id: "asc" },
            ]
          : (cfg.orderBy ?? { id: "asc" }),
    });
    if (cfg.model === "product" && !user.permissions.includes("cost.read"))
      for (const row of data) delete row.costPrice;
    if (exporting) {
      const quote = (v: unknown) => {
        let s = String(v ?? "");
        if (/^\s*[=+@-]/.test(s)) s = "'" + s;
        return '"' + s.replaceAll('"', '""') + '"';
      };
      const labels: Record<string, string> = {
        name: "ชื่อ",
        sku: "SKU",
        barcode: "บาร์โค้ด",
        code: "รหัส",
        province: "จังหวัด",
      };
      return new NextResponse(
        "\uFEFF" +
          [
            fields.map((k) => labels[k]),
            ...data.map((row: any) => fields.map((k) => row[k])),
          ]
            .map((values) => values.map(quote).join(","))
            .join("\r\n"),
        {
          headers: {
            "Content-Type": "text/csv;charset=utf-8",
            "Content-Disposition": 'attachment; filename="branchflow.csv"',
          },
        },
      );
    }
    if (paged)
      return ok({
        rows: data,
        total: await (prisma as any)[cfg.model].count({ where }),
        size,
      });
    return ok(data);
  });
}

export function makeCreateRoute(cfg: CrudConfig) {
  return handler(async (req: Request) => {
    const user = await requirePerm(cfg.permWrite ?? cfg.permRead);
    const body = await req.json();
    const data = cfg.toData(body);
    const created = await (prisma as any)[cfg.model].create({ data });
    await audit({
      userId: user.id,
      action: "CREATE",
      entity: cfg.model,
      entityId: created.id,
    });
    if (cfg.model === "product" && !user.permissions.includes("cost.read"))
      delete created.costPrice;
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
      const data = cfg.toData(body);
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
      if (cfg.model === "product" && !user.permissions.includes("cost.read"))
        delete updated.costPrice;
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
