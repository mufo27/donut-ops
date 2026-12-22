"use client";

// Lightweight reactive store for the currently selected outlet (สาขา).
// Same-tab switching previously relied on the `storage`/`focus` events, which do
// NOT fire in the tab that made the change — so pages kept stale data until a
// manual refresh. This store notifies subscribers synchronously on setOutlet().

const KEY = "donutops.outlet";
const listeners = new Set<() => void>();

export function getOutlet(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(KEY);
}

export function setOutlet(id: string | null) {
  if (typeof window === "undefined") return;
  if (id) localStorage.setItem(KEY, id);
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

export function subscribeOutlet(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
