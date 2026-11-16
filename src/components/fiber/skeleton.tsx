import { Skeleton } from "@/components/ui/skeleton";

export function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="กำลังโหลดรายการเส้นทาง">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 min-w-60 flex-1 rounded-control" />
        <Skeleton className="h-10 w-[170px] rounded-control" />
        <Skeleton className="h-10 w-[170px] rounded-control" />
        <Skeleton className="h-10 w-[170px] rounded-control" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[84px] rounded-card" />
        ))}
      </div>
      <div className="rounded-card border border-border bg-card shadow-card">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-4 border-b border-divider px-5 py-4 last:border-0">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3 max-w-96" />
              <Skeleton className="h-3 w-1/3 max-w-48" />
            </div>
            <Skeleton className="hidden h-6 w-16 rounded-full md:block" />
            <Skeleton className="h-4 w-32" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="กำลังโหลดข้อมูลเส้นทาง">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-[84px] rounded-card" />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[3fr_2fr]">
        <Skeleton className="h-72 rounded-card" />
        <Skeleton className="h-72 rounded-card" />
      </div>
    </div>
  );
}
