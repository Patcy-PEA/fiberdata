import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContractListSkeleton } from "@/components/contracts/skeleton";
import { QuotationFilters } from "@/components/quotations/quotation-filters";
import { QuotationList } from "@/components/quotations/quotation-list";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadQuotations } from "@/lib/quotations/load";

const item = navItem("/quotations");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function Content({ searchParams }: { searchParams: PageProps<"/quotations">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const q = one(sp.q)?.trim().toLowerCase();
  const s = one(sp.s);
  const all = await loadQuotations();
  const items = all.filter(
    (x) =>
      (!q || [x.companyName, x.letterNo, x.docContractNo, x.docTitle].some((v) => v?.toLowerCase().includes(q))) &&
      (s === "done" ? x.made : s === "waiting" ? !x.made : true),
  );
  return (
    <>
      {all.length > 0 && <QuotationFilters />}
      <QuotationList items={items} empty={all.length && !items.length ? "ไม่พบใบเสนอตามตัวกรอง" : undefined} />
    </>
  );
}

async function AddButton() {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return null;
  return (
    <Link href="/quotations/new" className={buttonVariants({ size: "lg" })}>
      <Plus aria-hidden="true" /> เพิ่มใบเสนอ
    </Link>
  );
}

export default function QuotationsPage({ searchParams }: PageProps<"/quotations">) {
  return (
    <>
      <PageHeader title={item.label} description={item.description} actions={<AddButton />} />
      <Suspense fallback={<ContractListSkeleton />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </>
  );
}
