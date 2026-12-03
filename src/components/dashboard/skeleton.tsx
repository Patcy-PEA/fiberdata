import { Skeleton } from "@/components/ui/skeleton";

/** โครงตอนโหลด — ตรงกับ layout: KPI 5 ใบ → การ์ดข้อมูลเขตเต็มความกว้าง → core | ประวัติ */
export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลด Dashboard">
      <Skeleton className="mb-3.5 h-4 w-72 bg-divider" />
      <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-[132px] rounded-card bg-divider" />
        ))}
      </div>
      <div className="flex flex-col gap-5">
        <Skeleton className="h-[480px] rounded-card bg-divider" />
        <Skeleton className="h-[440px] rounded-card bg-divider" />
        <div className="grid gap-5 lg:grid-cols-2">
          <Skeleton className="h-[170px] rounded-card bg-divider" />
          <Skeleton className="h-[200px] rounded-card bg-divider" />
        </div>
      </div>
    </div>
  );
}
