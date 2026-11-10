import { Skeleton } from "@/components/ui/skeleton";

export function ContractListSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="กำลังโหลดรายการสัญญา">
      <div className="flex flex-wrap gap-2">
        <Skeleton className="h-10 min-w-60 flex-1 rounded-control" />
        <Skeleton className="h-10 w-[170px] rounded-control" />
        <Skeleton className="h-10 w-[170px] rounded-control" />
        <Skeleton className="h-10 w-[170px] rounded-control" />
      </div>
      <div className="rounded-card border border-border bg-card shadow-card">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-4 border-b border-divider px-5 py-4 last:border-0">
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-2/3 max-w-72" />
            </div>
            <Skeleton className="hidden h-6 w-24 rounded-full md:block" />
            <Skeleton className="hidden h-4 w-36 lg:block" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}
