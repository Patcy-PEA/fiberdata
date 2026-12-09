import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CustomerFilters } from "@/components/customers/customer-filters";
import { CustomerTotals } from "@/components/customers/customer-totals";
import { CustomerList } from "@/components/customers/customer-list";
import { ListSkeleton } from "@/components/customers/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { listCustomers, loadRegions } from "@/lib/customers/load";

const item = navItem("/customers");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function CustomersContent({ searchParams }: { searchParams: PageProps<"/customers">["searchParams"] }) {
  await connection(); // ข้อมูลสดทุก request
  const sp = await searchParams;
  const query = { q: one(sp.q), group: one(sp.g), region: one(sp.r) };
  const [{ items, total }, regions] = await Promise.all([listCustomers(query), loadRegions()]);
  const filtered = !!(query.q || query.group || query.region);

  return (
    <div className="flex flex-col gap-4">
      <CustomerTotals items={items} />
      <CustomerFilters regions={regions} />
      <CustomerList items={items} total={total} filtered={filtered} />
    </div>
  );
}

async function AddButton() {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return null;
  return (
    <Link href="/customers/new" className={buttonVariants({ size: "lg" })}>
      <Plus aria-hidden="true" /> เพิ่มบริษัท
    </Link>
  );
}

export default function CustomersPage({ searchParams }: PageProps<"/customers">) {
  return (
    <>
      <PageHeader title={item.label} description={item.description} actions={<AddButton />} />
      <Suspense fallback={<ListSkeleton />}>
        <CustomersContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
