import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DeviceFilters } from "@/components/bandwidth/device-filters";
import { RouteFormButton } from "@/components/bandwidth/route-form";
import { RouteList, RouteTotals } from "@/components/bandwidth/route-list";
import { ListSkeleton } from "@/components/fiber/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadDeviceTotals, loadFilterOptions } from "@/lib/bandwidth/load";
import { listRoutes, loadRouteFormOptions } from "@/lib/bandwidth/load-routes";

const item = navItem("/bandwidth");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function BandwidthContent({ searchParams }: { searchParams: PageProps<"/bandwidth">["searchParams"] }) {
  await connection(); // ข้อมูลสดทุก request
  const sp = await searchParams;
  const query = { q: one(sp.q), region: one(sp.r), contract: one(sp.contract) };
  const [rows, { regions, contract }, totals] = await Promise.all([listRoutes(query), loadFilterOptions(query.contract), loadDeviceTotals()]);
  return (
    <div className="flex flex-col gap-4">
      <DeviceFilters regions={regions} />
      {contract && (
        <p className="text-sm text-ink-muted">
          แสดงเฉพาะเส้นทางของสัญญา{" "}
          <Link href={`/contracts/${contract.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
            {contract.contractNo}
          </Link>
        </p>
      )}
      <RouteTotals rows={rows} devices={totals} />
      <RouteList rows={rows} filtered={!!(query.q || query.region || query.contract)} />
    </div>
  );
}

/** เพิ่มเส้นทาง: กบท. และ กบข./กดส. (อุปกรณ์เพิ่มจากหน้าเส้นทาง/สถานที่) */
async function AddButton() {
  const user = await getCurrentUser();
  if (user.role !== "KBT" && user.role !== "TECH") return null;
  return <RouteFormButton options={await loadRouteFormOptions()} />;
}

export default function BandwidthPage({ searchParams }: PageProps<"/bandwidth">) {
  return (
    <>
      <PageHeader
        title={item.label}
        description={item.description}
        actions={
          <Suspense fallback={null}>
            <AddButton />
          </Suspense>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <BandwidthContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
