import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { DeviceFilters } from "@/components/bandwidth/device-filters";
import { DeviceFormButton } from "@/components/bandwidth/device-form";
import { DeviceList } from "@/components/bandwidth/device-list";
import { ListSkeleton } from "@/components/fiber/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { listDevices, loadDeviceFormOptions } from "@/lib/bandwidth/load";

const item = navItem("/bandwidth");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function BandwidthContent({ searchParams }: { searchParams: PageProps<"/bandwidth">["searchParams"] }) {
  await connection(); // ข้อมูลสดทุก request
  const sp = await searchParams;
  const query = { q: one(sp.q), region: one(sp.r), kind: one(sp.k), contract: one(sp.contract) };
  const { items, regions, contract } = await listDevices(query);
  return (
    <div className="flex flex-col gap-4">
      <DeviceFilters regions={regions} />
      {contract && (
        <p className="text-sm text-ink-muted">
          แสดงอุปกรณ์ที่มี port ของสัญญา{" "}
          <Link href={`/contracts/${contract.id}`} className="font-medium text-primary underline-offset-4 hover:underline">
            {contract.contractNo}
          </Link>
        </p>
      )}
      <DeviceList items={items} filtered={!!(query.q || query.region || query.kind || query.contract)} />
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
