import { z } from "zod";
import { ApiError } from "@/lib/api";

const day = 86400000;
export function thaiDate(value: Date) {
  return new Date(value.getTime() + 7 * 3600000).toISOString().slice(0, 10);
}
export function thaiStart(now = new Date()) {
  return new Date(thaiDate(now) + "T00:00:00+07:00");
}
export function reportDays(
  params: URLSearchParams,
  fallback: number,
  key = "days",
) {
  return z.coerce
    .number()
    .int()
    .positive()
    .max(3660)
    .parse(params.get(key) ?? fallback);
}
export function reportPeriod(params: URLSearchParams, days = 1) {
  const to = params.has("to") ? new Date(params.get("to")!) : new Date();
  if (!Number.isFinite(to.getTime()))
    throw new ApiError("VALIDATION", "วันสิ้นสุดไม่ถูกต้อง", 422);
  const from = params.has("from")
    ? new Date(params.get("from")!)
    : new Date(thaiStart(to).getTime() - (days - 1) * day);
  if (!Number.isFinite(from.getTime()) || from > to)
    throw new ApiError("VALIDATION", "ช่วงวันที่ไม่ถูกต้อง", 422);
  return { from, to };
}
