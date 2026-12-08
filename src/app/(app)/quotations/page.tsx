import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContractListSkeleton } from "@/components/contracts/skeleton";
import { QuotationList } from "@/components/quotations/quotation-list";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { loadQuotations } from "@/lib/quotations/load";

const item = navItem("/quotations");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

async function Content() {
  await connection();
  return <QuotationList items={await loadQuotations()} />;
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

export default function QuotationsPage() {
  return (
    <>
      <PageHeader title={item.label} description={item.description} actions={<AddButton />} />
      <Suspense fallback={<ContractListSkeleton />}>
        <Content />
      </Suspense>
    </>
  );
}
