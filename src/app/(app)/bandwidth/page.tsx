import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CircuitList, CircuitTotals } from "@/components/bandwidth/circuit-list";
import { DeviceFilters } from "@/components/bandwidth/device-filters";
import { DeviceFormButton } from "@/components/bandwidth/device-form";
import { ListSkeleton } from "@/components/fiber/skeleton";
import { ReservationsButton } from "@/components/reservations/reservations-button";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadDeviceFormOptions, loadDeviceTotals, loadFilterOptions } from "@/lib/bandwidth/load";
import { listCircuits } from "@/lib/bandwidth/load-circuits";

const item = navItem("/bandwidth");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function BandwidthContent({ searchParams }: { searchParams: PageProps<"/bandwidth">["searchParams"] }) {
  await connection(); // ข้อมูลสดทุก request
  const sp = await searchParams;
  const query = { q: one(sp.q), region: one(sp.r), contract: one(sp.contract) };
  const [rows, { regions, contract }, totals] = await Promise.all([listCircuits(query), loadFilterOptions(query.contract), loadDeviceTotals()]);
  return (
    <div className="flex flex-col gap-4">
      <DeviceFilters regions={regions} />
      {contract && (
        <p className="text-sm text-ink-muted">
          แสดงเฉพาะวงจรของสัญญา{" "}
          <Link href={`/contracts/${contract.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
            {contract.contractNo}
          </Link>
        </p>
      )}
      <CircuitTotals rows={rows} devices={totals} />
      <CircuitList rows={rows} filtered={!!(query.q || query.region || query.contract)} />
    </div>
  );
}

/** เพิ่มอุปกรณ์: กบท. และ กบข./กดส. */
async function AddButton() {
  const user = await getCurrentUser();
  if (user.role !== "KBT" && user.role !== "TECH") return null;
  return <DeviceFormButton options={await loadDeviceFormOptions()} />;
}

export default function BandwidthPage({ searchParams }: PageProps<"/bandwidth">) {
  return (
    <>
      <PageHeader
        title={item.label}
        description={item.description}
        actions={
          <>
            <Suspense fallback={null}>
              <ReservationsButton kind="BANDWIDTH" />
            </Suspense>
            <Suspense fallback={null}>
              <AddButton />
            </Suspense>
          </>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <BandwidthContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
