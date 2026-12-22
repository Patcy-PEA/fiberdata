import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ListSkeleton } from "@/components/fiber/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { SiteFilters } from "@/components/sites/site-filters";
import { SiteFormButton } from "@/components/sites/site-form";
import { SiteList } from "@/components/sites/site-list";
import { getCurrentUser } from "@/lib/auth";
import { listSites, loadSiteFormOptions } from "@/lib/sites/load";

const item = navItem("/sites");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function SitesContent({ searchParams }: { searchParams: PageProps<"/sites">["searchParams"] }) {
  await connection(); // ข้อมูลสดทุก request
  const sp = await searchParams;
  const query = { q: one(sp.q), region: one(sp.r), province: one(sp.p) };
  const [{ items, regions, provinces }, user] = await Promise.all([listSites(query), getCurrentUser()]);
  const canEdit = user.role === "KBT" || user.role === "TECH";
  return (
    <div className="flex flex-col gap-4">
      <SiteFilters regions={regions} provinces={provinces} />
      <SiteList items={items} filtered={!!(query.q || query.region || query.province)} canEdit={canEdit} />
    </div>
  );
}

/** เพิ่มสถานที่เอง: กบท. และ กบข./กดส. (ปกติสถานที่ถูกสร้างจากรายการบริการ “สถานที่” ในสัญญา) */
async function AddButton() {
  const user = await getCurrentUser();
  if (user.role !== "KBT" && user.role !== "TECH") return null;
  return <SiteFormButton options={await loadSiteFormOptions()} />;
}

export default function SitesPage({ searchParams }: PageProps<"/sites">) {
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
        <SitesContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
