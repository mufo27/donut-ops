"use client";
import { PageHeader } from "@/components/PageHeader";
import { WorkQueue } from "@/components/WorkQueue";
import { useOutlet } from "@/hooks/useOutlet";

export default function ApprovalsPage() {
  const outlet = useOutlet();
  return (
    <div className="space-y-5">
      <div>
        <PageHeader />
        <p className="text-sm text-muted-foreground mt-1">
          รวมรายการรออนุมัติ รอรับของ ระหว่างจัดส่ง กะรอตรวจสอบ และประวัติ
        </p>
      </div>
      <WorkQueue key={outlet} />
    </div>
  );
}
