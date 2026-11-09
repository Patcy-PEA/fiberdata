import { Skeleton } from "@/components/ui/skeleton";

export function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="กำลังโหลด Dashboard">
      <Skeleton className="mb-3.5 h-4 w-72 bg-divider" />
      <div className="mb-5 grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-[132px] rounded-card bg-divider" />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-[320px] rounded-card bg-divider" />
          <Skeleton className="h-[170px] rounded-card bg-divider" />
        </div>
        <Skeleton className="h-[360px] rounded-card bg-divider" />
      </div>
    </div>
  );
}
