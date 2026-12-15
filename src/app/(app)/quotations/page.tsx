import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ViewTabs } from "@/components/connections/views-tabs";
import { ContractListSkeleton } from "@/components/contracts/skeleton";
import { QuotationFilters, type QuotationTab } from "@/components/quotations/quotation-filters";
import { QuotationList } from "@/components/quotations/quotation-list";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { loadQuotations } from "@/lib/quotations/load";

const item = navItem("/quotations");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function Content({ searchParams }: { searchParams: PageProps<"/quotations">["searchParams"] }) {
  await connection();
  const sp = await searchParams;
  const q = one(sp.q)?.trim().toLowerCase();
  const tab: QuotationTab = one(sp.s) === "done" ? "done" : "waiting";
  const [all, waitingConnections] = await Promise.all([loadQuotations(), db.connectionConfirmation.count({ where: { status: "SENT" } })]);
  const matched = all.filter((x) => !q || [x.companyName, x.letterNo, x.docContractNo, x.docTitle].some((v) => v?.toLowerCase().includes(q)));
  const counts = { waiting: matched.filter((x) => !x.made).length, done: matched.filter((x) => x.made).length };
  const items = matched.filter((x) => (tab === "done") === x.made);
  const empty = q ? "ไม่พบใบเสนอตามคำค้น" : tab === "done" ? "ยังไม่มีใบเสนอที่จัดทำแล้ว" : "ไม่มีใบเสนอที่รอจัดทำ";
  return (
    <>
      <ViewTabs active="quotations" waiting={waitingConnections} />
      {all.length > 0 && <QuotationFilters tab={tab} counts={counts} />}
      <QuotationList items={items} empty={all.length ? empty : undefined} />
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
