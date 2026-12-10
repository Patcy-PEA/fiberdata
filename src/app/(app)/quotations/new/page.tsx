import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReadOnly } from "@/components/contracts/form/read-only";
import { QuotationForm } from "@/components/quotations/quotation-form";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadContractFormOptions } from "@/lib/contracts/load-form";
import { loadContractChoices } from "@/lib/quotations/base-contract";
import { emptyQuotation } from "@/lib/quotations/validate";
import { saveQuotation } from "../actions";

export const metadata: Metadata = { title: "เพิ่มใบเสนอค่าบริการ · Fiber Data" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function NewQuotation({ searchParams }: PageProps<"/quotations/new">) {
  await connection();
  const user = await getCurrentUser();
  if (user.role !== "KBT") return <ReadOnly backHref="/quotations" message="การสร้างหรือแก้ไขใบเสนอทำได้เฉพาะ กบท." />;
  const [options, contracts, sp] = await Promise.all([loadContractFormOptions(), loadContractChoices(), searchParams]);
  // เปิดจากหน้าบริษัท (?customer=) → เลือกบริษัทไว้ให้
  const customerId = options.customers.find((c) => c.id === one(sp.customer))?.id ?? "";
  return <QuotationForm options={options} contracts={contracts} initial={emptyQuotation(customerId)} action={saveQuotation.bind(null, null)} cancelHref="/quotations" attachFiles />;
}

export default function NewQuotationPage(props: PageProps<"/quotations/new">) {
  return (
    <>
      <PageHeader title="เพิ่มใบเสนอค่าบริการ" description="เลือกบริษัทและเส้นทางที่ใช้บริการ — ระบบคำนวณค่าบริการตามอัตราเดียวกับสัญญา" />
      <Suspense>
        <NewQuotation {...props} />
      </Suspense>
    </>
  );
}
