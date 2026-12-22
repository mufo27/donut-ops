"use client";
import { useSyncExternalStore } from "react";
import { subscribeOutlet, getOutlet } from "@/lib/outletStore";

export function useOutlet(): string | null {
  return useSyncExternalStore(subscribeOutlet, getOutlet, () => null);
}
