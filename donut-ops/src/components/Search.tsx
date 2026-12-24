"use client";
import { useMemo, useState } from "react";
import { Search as SearchIcon, X } from "lucide-react";
import { Input } from "@/components/ui/input";

// แปลงข้อมูล 1 แถวเป็นข้อความสำหรับค้นหา (ใช้กับตารางทั่วไป)
// รวมเฉพาะค่าที่เป็น string/number และค่าในออบเจ็กต์ย่อย 1 ระดับ (เช่น category.name)
export function rowToText(row: any): string {
  if (row == null) return "";
  const parts: string[] = [];
  for (const v of Object.values(row)) {
    if (typeof v === "string" || typeof v === "number") parts.push(String(v));
    else if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const vv of Object.values(v)) {
        if (typeof vv === "string" || typeof vv === "number")
          parts.push(String(vv));
      }
    }
  }
  return parts.join(" ");
}

// ค้นหาแบบ client-side: กรอกคำค้น → คืนเฉพาะแถวที่ตรง
export function useSearch<T>(
  rows: T[],
  getText: (row: T) => string = (r) => rowToText(r),
) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!query) return rows;
    return rows.filter((r) => getText(r).toLowerCase().includes(query));
  }, [rows, query, getText]);
  return { q, setQ, rows: filtered, active: query.length > 0 };
}

export function SearchInput({
  value,
  onChange,
  placeholder = "ค้นหา…",
  className = "",
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={`relative min-w-0 max-w-full ${className}`}>
      <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 pl-8 pr-8 text-sm"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label="ล้างคำค้น"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
