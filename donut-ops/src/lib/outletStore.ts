"use client";

// Lightweight reactive store for the currently selected outlet or view scope.
// Same-tab switching notifies subscribers synchronously on setOutlet()/setViewScope().

export type ViewKind = "all" | "region" | "dc" | "store";

export type ViewScope = {
  kind: ViewKind;
  outletId: string | null;
  region: string | null;
};

const OUTLET_KEY = "donutops.outlet";
const SCOPE_KEY = "donutops.viewScope";
const listeners = new Set<() => void>();

const DEFAULT_SCOPE: ViewScope = {
  kind: "all",
  outletId: null,
  region: null,
};

let cachedRaw: string | null | undefined;
let cachedScope: ViewScope = DEFAULT_SCOPE;

function notify() {
  listeners.forEach((l) => l());
}

export function getOutlet(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(OUTLET_KEY);
}

export function getViewScope(): ViewScope {
  if (typeof window === "undefined") return DEFAULT_SCOPE;
  const raw = localStorage.getItem(SCOPE_KEY);
  const outlet = localStorage.getItem(OUTLET_KEY);
  const sig = `${raw ?? ""}|${outlet ?? ""}`;
  if (sig === cachedRaw) return cachedScope;
  cachedRaw = sig;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<ViewScope>;
      if (parsed.kind === "region" && parsed.region) {
        cachedScope = {
          kind: "region",
          outletId: null,
          region: parsed.region,
        };
        return cachedScope;
      }
      if (
        (parsed.kind === "dc" || parsed.kind === "store") &&
        parsed.outletId
      ) {
        cachedScope = {
          kind: parsed.kind,
          outletId: parsed.outletId,
          region: parsed.region ?? null,
        };
        return cachedScope;
      }
      if (parsed.kind === "all") {
        cachedScope = DEFAULT_SCOPE;
        return cachedScope;
      }
    } catch {
      // fall through to outlet key
    }
  }
  cachedScope = outlet
    ? { kind: "store", outletId: outlet, region: null }
    : DEFAULT_SCOPE;
  return cachedScope;
}

export function setViewScope(scope: ViewScope) {
  if (typeof window === "undefined") return;
  localStorage.setItem(SCOPE_KEY, JSON.stringify(scope));
  if (scope.outletId) localStorage.setItem(OUTLET_KEY, scope.outletId);
  else localStorage.removeItem(OUTLET_KEY);
  cachedRaw = undefined;
  notify();
}

export function setOutlet(id: string | null) {
  setViewScope(
    id ? { kind: "store", outletId: id, region: null } : DEFAULT_SCOPE,
  );
}

export function subscribeOutlet(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function scopeParams(scope: ViewScope): URLSearchParams {
  const params = new URLSearchParams();
  if (scope.outletId) params.set("outletId", scope.outletId);
  else if (scope.kind === "region" && scope.region)
    params.set("region", scope.region);
  return params;
}
