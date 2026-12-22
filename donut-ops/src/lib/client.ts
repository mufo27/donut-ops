"use client";
export async function api<T = any>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(`/api/v1${path}`, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(j?.error?.message || `Request failed (${res.status})`);
  return j.data as T;
}
