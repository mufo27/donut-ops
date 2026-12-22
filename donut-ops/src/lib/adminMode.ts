"use client";
import { useSyncExternalStore } from "react";

// โหมด sidebar ของแอดมิน: false = curated (ตามบทบาทจริง ซ่อนเมนูปฏิบัติการ), true = เต็มรูปแบบ (ทุกอย่าง)
const KEY = "donutops.adminfull";
const listeners = new Set<() => void>();

export function getAdminFull(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(KEY) === "1";
}
export function setAdminFull(v: boolean) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, v ? "1" : "0");
  listeners.forEach((l) => l());
}
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};
export function useAdminFull(): boolean {
  return useSyncExternalStore(subscribe, getAdminFull, () => false);
}
