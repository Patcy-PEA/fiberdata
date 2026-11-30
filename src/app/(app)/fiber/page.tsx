import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SegmentFilters } from "@/components/fiber/segment-filters";
import { SegmentList } from "@/components/fiber/segment-list";
import { ListSkeleton } from "@/components/fiber/skeleton";
import { ReservationsButton } from "@/components/reservations/reservations-button";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadRegions } from "@/lib/customers/load";
import { listSegments } from "@/lib/fiber/load";

const item = navItem("/fiber");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function FiberContent({ searchParams }: { searchParams: PageProps<"/fiber">["searchParams"] }) {
  await connection(); // ข้อมูลสดทุก request
  const sp = await searchParams;
  const query = { q: one(sp.q), region: one(sp.r), cable: one(sp.c), usage: one(sp.u) };
  const [{ items, total }, regions] = await Promise.all([listSegments(query), loadRegions()]);
  const filtered = !!(query.q || query.region || query.cable || query.usage);

  return (
    <div className="flex flex-col gap-4">
      <SegmentFilters regions={regions} />
      <SegmentList items={items} total={total} filtered={filtered} />
    </div>
  );
}

/** REQUIREMENTS §2: เพิ่ม/แก้ไข/ลบเส้นทาง Fiber เฉพาะ กบท. */
async function AddButton() {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return null;
  return (
    <Link href="/fiber/new" className={buttonVariants({ size: "lg" })}>
      <Plus aria-hidden="true" /> เพิ่มเส้นทาง
    </Link>
  );
}

export default function FiberPage({ searchParams }: PageProps<"/fiber">) {
  return (
    <>
      <PageHeader
        title={item.label}
        description={item.description}
        actions={
          <>
            <Suspense fallback={null}>
              <ReservationsButton kind="FIBER" />
            </Suspense>
            <AddButton />
          </>
        }
      />
      <Suspense fallback={<ListSkeleton />}>
        <FiberContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
