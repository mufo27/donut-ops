"use client";
import { Button } from "@/components/ui/button";
import { useSyncExternalStore } from "react";
import type { UseQueryResult } from "@tanstack/react-query";

function subscribe(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}
export function useQueryStatus(queries: UseQueryResult<unknown, unknown>[]) {
  const online = useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
  const offline = !online || queries.some((q) => q.isPaused);
  const failed = queries.filter((q) => q.isError);
  const loading = queries.some((q) => q.isLoading);
  const refreshing = queries.some((q) => q.isFetching);
  const blocked = offline || failed.length > 0 || loading;
  const message = offline
    ? "ออฟไลน์ กรุณาตรวจสอบการเชื่อมต่อ"
    : failed.length
      ? "โหลดข้อมูลไม่สำเร็จ"
      : loading
        ? "กำลังโหลดข้อมูล…"
        : refreshing
          ? "กำลังอัปเดตข้อมูล…"
          : "";
  const notice = message ? (
    <div
      role={failed.length ? "alert" : "status"}
      className="flex items-center gap-3 p-4 text-sm"
    >
      {message}
      {(offline || failed.length > 0) && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            for (const q of offline ? queries : failed) void q.refetch();
          }}
        >
          ลองใหม่
        </Button>
      )}
    </div>
  ) : null;
  return { notice, blocked, refreshing };
}

export function queryFailure(
  results: Pick<UseQueryResult, "refetch" | "isError" | "fetchStatus">[],
) {
  const queries = results.filter(
    (q) => q.isError && q.fetchStatus !== "paused",
  );
  if (!queries.length) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3 p-4 text-sm">
      โหลดข้อมูลไม่สำเร็จ
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          for (const query of queries) void query.refetch();
        }}
      >
        ลองใหม่
      </Button>
    </div>
  );
}
