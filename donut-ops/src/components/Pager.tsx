"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";

// client-side pagination: ใช้กับตารางทุกหน้า (ข้อมูลโหลดครบแล้วแบ่งแสดง)
// resetKey เปลี่ยนเมื่อไหร่ (เช่น คำค้นในช่องค้นหา) → เด้งกลับหน้า 1
export function usePagination<T>(rows: T[], pageSize = 10, resetKey?: unknown) {
  const [page, setPage] = useState(1);
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  useEffect(() => {
    setPage(1);
  }, [resetKey]);
  // ถ้าข้อมูลหด/กรองแล้วหน้าปัจจุบันเกิน → เด้งกลับหน้าสุดท้าย
  useEffect(() => {
    if (page > pages) setPage(pages);
  }, [page, pages]);
  const slice = useMemo(
    () => rows.slice((page - 1) * pageSize, page * pageSize),
    [rows, page, pageSize],
  );
  return { page, setPage, pages, total, slice, pageSize };
}

export function Pager({
  page,
  pages,
  total,
  onPage,
  unit = "รายการ",
  note,
}: {
  page: number;
  pages: number;
  total: number;
  onPage: (p: number) => void;
  unit?: string;
  note?: React.ReactNode;
}) {
  if (total === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 text-sm">
      <span className="text-xs text-muted-foreground num">
        {total} {unit} · หน้า {page}/{pages}
        {note ? (
          <span className="text-muted-foreground/75"> · {note}</span>
        ) : null}
      </span>
      <div className="flex flex-wrap items-center gap-1">
        <Button
          variant="outline"
          size="icon"
          className="h-9 w-9 sm:h-7 sm:w-7"
          aria-label="หน้าก่อน"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        {Array.from({ length: pages }, (_, i) => i + 1)
          .filter((p) => p === 1 || p === pages || Math.abs(p - page) <= 1)
          .reduce<(number | "…")[]>((acc, p, i, arr) => {
            if (i > 0 && p - (arr[i - 1] as number) > 1) acc.push("…");
            acc.push(p);
            return acc;
          }, [])
          .map((p, i) =>
            p === "…" ? (
              <span
                key={`e${i}`}
                className="hidden sm:inline px-1 text-muted-foreground"
              >
                …
              </span>
            ) : (
              <Button
                key={p}
                aria-current={p === page ? "page" : undefined}
                variant={p === page ? "default" : "ghost"}
                size="icon"
                className="hidden sm:inline-flex h-7 w-7 num text-xs"
                onClick={() => onPage(p as number)}
              >
                {p}
              </Button>
            ),
          )}
        <Button
          variant="outline"
          size="icon"
          className="h-9 w-9 sm:h-7 sm:w-7"
          aria-label="หน้าถัดไป"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
