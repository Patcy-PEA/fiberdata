import { Skeleton } from "@/components/ui/skeleton";

export function ListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="กำลังโหลดรายการคู่สัญญา">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 min-w-60 flex-1 rounded-control" />
        <Skeleton className="h-10 w-28 rounded-control" />
        <Skeleton className="h-10 w-24 rounded-control" />
        <Skeleton className="h-10 w-28 rounded-control" />
      </div>
      <div className="rounded-card border border-border bg-card shadow-card">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex items-center gap-4 border-b border-divider px-5 py-4 last:border-0">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-2/3 max-w-80" />
              <Skeleton className="h-3 w-1/3 max-w-48" />
            </div>
            <Skeleton className="hidden h-6 w-24 rounded-full md:block" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="กำลังโหลดข้อมูลคู่สัญญา">
      <Skeleton className="h-40 rounded-card" />
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr]">
        <Skeleton className="h-64 rounded-card" />
        <Skeleton className="h-64 rounded-card" />
      </div>
    </div>
  );
}
