"use client";
import { useSyncExternalStore } from "react";
import {
  subscribeOutlet,
  getOutlet,
  getViewScope,
  type ViewScope,
} from "@/lib/outletStore";

const SERVER_SCOPE: ViewScope = {
  kind: "all",
  outletId: null,
  region: null,
};

export function useOutlet(): string | null {
  return useSyncExternalStore(subscribeOutlet, getOutlet, () => null);
}

export function useViewScope(): ViewScope {
  return useSyncExternalStore(
    subscribeOutlet,
    getViewScope,
    () => SERVER_SCOPE,
  );
}
