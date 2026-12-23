import { NextResponse } from "next/server";
import { buildOpenApi } from "@/lib/openapi";
import { getCurrentUser } from "@/lib/session";

// สเปก OpenAPI — ต้องเข้าสู่ระบบก่อนดู (Swagger UI ส่ง cookie ให้อัตโนมัติ)
export async function GET() {
  const user = await getCurrentUser();
  if (!user)
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "ต้องเข้าสู่ระบบก่อนดู API docs" } },
      { status: 401 },
    );
  if (!user.permissions.includes("admin.view"))
    return NextResponse.json(
      { error: { code: "FORBIDDEN", message: "เฉพาะผู้ดูแลระบบ" } },
      { status: 403 },
    );
  return NextResponse.json(buildOpenApi());
}
