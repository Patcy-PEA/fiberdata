import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { RouteFilters } from "@/components/ducts/route-filters";
import { RouteList } from "@/components/ducts/route-list";
import { ListSkeleton } from "@/components/fiber/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadRegions } from "@/lib/customers/load";
import { listRoutes } from "@/lib/ducts/load";

const item = navItem("/ducts");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function DuctsContent({ searchParams }: { searchParams: PageProps<"/ducts">["searchParams"] }) {
  await connection(); // ข้อมูลสดทุก request
  const sp = await searchParams;
  const query = { q: one(sp.q), region: one(sp.r), contract: one(sp.contract) };
  const [{ items, total }, regions] = await Promise.all([listRoutes(query), loadRegions()]);
  const filtered = !!(query.q || query.region || query.contract);

  return (
    <div className="flex flex-col gap-4">
      <RouteFilters regions={regions} />
      {query.contract && <p className="text-sm text-ink-muted">แสดงเฉพาะจุดท่อที่สัญญานี้ใช้ — กด “ล้างตัวกรอง” เพื่อดูทุกจุด</p>}
      <RouteList items={items} total={total} filtered={filtered} />
    </div>
  );
}

/** กบท. และ กบข./กดส. เพิ่ม/แก้ไข/ลบจุดท่อได้ ผู้บริหารดูอย่างเดียว */
async function AddButton() {
  const user = await getCurrentUser();
  if (user.role !== "KBT" && user.role !== "TECH") return null;
  return (
    <Link href="/ducts/new" className={buttonVariants({ size: "lg" })}>
      <Plus aria-hidden="true" /> เพิ่มจุด
    </Link>
  );
}

export default function DuctsPage({ searchParams }: PageProps<"/ducts">) {
  return (
    <>
      <PageHeader title={item.label} description={item.description} actions={<AddButton />} />
      <Suspense fallback={<ListSkeleton />}>
        <DuctsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
