import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DeviceFilters } from "@/components/bandwidth/device-filters";
import { RouteFormButton } from "@/components/bandwidth/route-form";
import { RouteList, RouteTotals } from "@/components/bandwidth/route-list";
import { ListSkeleton } from "@/components/fiber/skeleton";
import { ReservationsButton } from "@/components/reservations/reservations-button";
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
  const showAll = one(sp.all) === "1";
  // ดึงรวมเส้นที่เลิกใช้แล้วมาครั้งเดียว: แสดงเฉพาะที่ยังใช้ (ค่าเริ่มต้น) แต่นับที่ซ่อนไว้ให้ปุ่มสลับ
  const [found, { regions, contract }, totals] = await Promise.all([listRoutes({ ...query, all: true }), loadFilterOptions(query.contract), loadDeviceTotals()]);
  const retired = found.filter((r) => r.retired).length;
  const rows = showAll ? found : found.filter((r) => !r.retired);
  const toggle = new URLSearchParams(Object.entries({ q: query.q, r: query.region, contract: query.contract }).filter((e): e is [string, string] => !!e[1]));
  if (!showAll) toggle.set("all", "1");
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
      {(retired > 0 || showAll) && (
        <p className="text-sm text-ink-muted">
          <Link href={`/bandwidth${toggle.size ? `?${toggle}` : ""}`} className="font-medium text-primary underline-offset-4 hover:underline">
            {showAll ? "ซ่อนเส้นทางที่เลิกใช้แล้ว" : `แสดงเส้นทางที่เลิกใช้แล้ว (${retired})`}
          </Link>{" "}
          — เส้นทางที่เคยอยู่ในสัญญา แต่ตอนนี้ไม่มีสัญญาที่ใช้และไม่มี port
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
