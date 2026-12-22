"use client";
import { useRef } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Upload, Download, FileSpreadsheet } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/client";
import { dt } from "@/lib/utils";
import { toast } from "sonner";

export default function ImportPanel() {
  const qc = useQueryClient();
  const ingRef = useRef<HTMLInputElement>(null);
  const prodRef = useRef<HTMLInputElement>(null);
  const { data: jobs } = useQuery({
    queryKey: ["import-jobs"],
    queryFn: () => api("/import/jobs"),
  });

  async function upload(type: string, file: File) {
    const fd = new FormData();
    fd.append("file", file);
    try {
      const res = await fetch(`/api/v1/import/${type}`, {
        method: "POST",
        body: fd,
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j?.error?.message || "import ล้มเหลว");
      toast.success(`import: สำเร็จ ${j.data.okRows}/${j.data.totalRows} แถว`);
      qc.invalidateQueries({ queryKey: ["import-jobs"] });
      qc.invalidateQueries({ queryKey: ["ingredients"] });
      qc.invalidateQueries({ queryKey: ["products"] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }
  const dl = async (type: string) => {
    const res = await fetch(`/api/v1/import/template/${type}`);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `donutops-${type}-template.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="grid md:grid-cols-2 gap-4">
        {[
          ["ingredients", "Import วัตถุดิบ", ingRef],
          ["products", "Import สินค้า/เมนู", prodRef],
        ].map(([type, label, ref]: any) => (
          <Card key={type}>
            <CardContent className="p-5">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <FileSpreadsheet className="h-4 w-4" /> {label}
              </div>
              <p className="text-xs text-muted-foreground mt-1 mb-3">
                {type === "ingredients"
                  ? "คอลัมน์: name, unit, costPerUnit, reorderQty, shelfLifeDays"
                  : "คอลัมน์: sku, name, category, retailPrice, wholesalePrice"}
              </p>
              <div className="flex gap-2">
                <input
                  ref={ref}
                  type="file"
                  accept=".xlsx,.xls"
                  className="hidden"
                  onChange={(e: any) =>
                    e.target.files[0] && upload(type, e.target.files[0])
                  }
                />
                <Button size="sm" onClick={() => ref.current?.click()}>
                  <Upload /> เลือกไฟล์
                </Button>
                <Button size="sm" variant="outline" onClick={() => dl(type)}>
                  <Download /> Template
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card>
        <div className="border-b px-5 py-3.5 font-semibold text-sm">
          ประวัติการ Import
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>เวลา</TableHead>
              <TableHead>ชนิด</TableHead>
              <TableHead>ไฟล์</TableHead>
              <TableHead className="text-right">สำเร็จ/รวม</TableHead>
              <TableHead>สถานะ</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(jobs ?? []).map((j: any) => (
              <TableRow key={j.id}>
                <TableCell className="text-muted-foreground text-xs">
                  {dt(j.createdAt)}
                </TableCell>
                <TableCell>{j.type}</TableCell>
                <TableCell>{j.fileName}</TableCell>
                <TableCell className="text-right num">
                  {j.okRows}/{j.totalRows}
                </TableCell>
                <TableCell>
                  <Badge
                    variant={
                      j.status === "DONE"
                        ? "success"
                        : j.status === "PARTIAL"
                          ? "warning"
                          : "destructive"
                    }
                  >
                    {j.status}
                  </Badge>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
