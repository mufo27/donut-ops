"use client";
export async function api<T = any>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1${path}`, {
      headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
      ...init,
    });
  } catch {
    throw new Error("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่");
  }
  const j = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = j?.error?.message;
    if (msg) throw new Error(msg);
    if (res.status === 401)
      throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
    if (res.status === 403)
      throw new Error("คุณไม่มีสิทธิ์ทำรายการนี้");
    if (res.status === 404) throw new Error("ไม่พบข้อมูลที่ต้องการ");
    throw new Error("ดำเนินการไม่สำเร็จ กรุณาลองใหม่อีกครั้ง");
  }
  return j.data as T;
}
