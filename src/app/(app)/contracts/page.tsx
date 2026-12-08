import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContractFilters } from "@/components/contracts/contract-filters";
import { ContractTotals } from "@/components/contracts/contract-totals";
import { ContractList } from "@/components/contracts/contract-list";
import { ContractListSkeleton } from "@/components/contracts/skeleton";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { summarizeContracts } from "@/lib/contracts/compute";
import { listContracts } from "@/lib/contracts/load";
import { loadRegions } from "@/lib/customers/load";

const item = navItem("/contracts");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function ContractsContent({ searchParams }: { searchParams: PageProps<"/contracts">["searchParams"] }) {
  await connection(); // ข้อมูลสดทุก request
  const sp = await searchParams;
  const query = { q: one(sp.q), status: one(sp.s), region: one(sp.r), service: one(sp.t) };
  const [{ items, total }, regions] = await Promise.all([listContracts(query), loadRegions()]);
  const filtered = !!(query.q || query.status || query.region || query.service);

  return (
    <div className="flex flex-col gap-4">
      <ContractFilters regions={regions} />
      <ContractTotals s={summarizeContracts(items)} />
      <ContractList items={items} total={total} filtered={filtered} />
    </div>
  );
}

async function AddButton() {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return null;
  return (
    <Link href="/contracts/new" className={buttonVariants({ size: "lg" })}>
      <Plus aria-hidden="true" /> เพิ่มสัญญา
    </Link>
  );
}

export default function ContractsPage({ searchParams }: PageProps<"/contracts">) {
  return (
    <>
      <PageHeader title={item.label} description={item.description} actions={<AddButton />} />
      <Suspense fallback={<ContractListSkeleton />}>
        <ContractsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
