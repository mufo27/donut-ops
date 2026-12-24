import { errorEvent } from "@/lib/runtime";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { hasPerm } from "@/lib/rbac";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}
export function fail(code: string, message: string, status = 400) {
  return NextResponse.json({ error: { code, message } }, { status });
}
export class ApiError extends Error {
  code: string;
  status: number;
  constructor(code: string, message: string, status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}
export async function requireAuth() {
  const user = await getCurrentUser();
  if (!user) throw new ApiError("UNAUTHORIZED", "ต้องเข้าสู่ระบบก่อน", 401);
  return user;
}
export async function requirePerm(key: string) {
  const user = await requireAuth();
  if (!hasPerm(user.permissions, key))
    throw new ApiError("FORBIDDEN", `ไม่มีสิทธิ์: ${key}`, 403);
  return user;
}
export function handler(fn: (req: Request, ctx: any) => Promise<NextResponse>) {
  return async (req: Request, ctx: any) => {
    try {
      return await fn(req, ctx);
    } catch (e: any) {
      if (e?.digest === "DYNAMIC_SERVER_USAGE") throw e;
      if (e instanceof ApiError) return fail(e.code, e.message, e.status);
      if (e instanceof SyntaxError && /JSON/i.test(e.message))
        return fail("VALIDATION", "รูปแบบ JSON ไม่ถูกต้อง", 400);
      if (e instanceof ZodError) {
        const first = e.issues?.[0];
        const field = first?.path?.join(".") || "ข้อมูล";
        return fail(
          "VALIDATION",
          `ข้อมูลไม่ถูกต้อง (${field}): ${first?.message ?? "รูปแบบไม่ถูกต้อง"}`,
          400,
        );
      }
      if (e instanceof Prisma.PrismaClientKnownRequestError) {
        if (e.code === "P2002")
          return fail("DUPLICATE", "ข้อมูลซ้ำกับรายการที่มีอยู่", 409);
        if (e.code === "P2025") return fail("NOT_FOUND", "ไม่พบข้อมูล", 404);
        if (e.code === "P2003") return fail("FK", "มีความเกี่ยวข้องของข้อมูล", 400);
      }
      const event = errorEvent("api", e);
      console.error(event);
      return fail("INTERNAL", "เกิดข้อผิดพลาดภายใน อ้างอิง " + event.id, 500);
    }
  };
}
export function num(v: any): number {
  if (v === null || v === undefined) return 0;
  return typeof v === "number" ? v : Number(v);
}
