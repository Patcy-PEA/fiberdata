import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContractForm } from "@/components/contracts/form/contract-form";
import { ReadOnly } from "@/components/contracts/form/read-only";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadContractFormOptions } from "@/lib/contracts/load-form";
import { loadQuotation } from "@/lib/quotations/load";
import { draftToContractPhases } from "@/lib/quotations/to-contract";
import { createContract } from "../actions";

export const metadata: Metadata = { title: "เพิ่มสัญญา · Fiber Data" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function NewContract({ searchParams }: PageProps<"/contracts/new">) {
  await connection();
  const user = await getCurrentUser();
  if (user.role !== "KBT") return <ReadOnly backHref="/contracts" />;
  const [options, sp] = await Promise.all([loadContractFormOptions(), searchParams]);
  // สร้างจากใบเสนอ (?quotation=) → นำบริษัท ระยะ และรายการมาตั้งต้น; ใบที่ทำสัญญาแล้วไม่นำมาใช้ซ้ำ
  const qid = one(sp.quotation);
  const q = qid ? await loadQuotation(qid) : null;
  const quote = q && !q.contractId ? q : null;
  // เปิดจากหน้าลูกค้า (?customer=) → เลือกบริษัทไว้ให้
  const customerId = options.customers.find((c) => c.id === (quote?.customerId ?? one(sp.customer)))?.id;
  return (
    <ContractForm
      mode="create"
      action={createContract}
      options={options}
      cancelHref={quote ? `/quotations/${quote.id}` : "/contracts"}
      submitLabel="บันทึกสัญญา"
      initialHeader={customerId ? { customerId } : undefined}
      initialPhases={quote ? draftToContractPhases(quote.phases) : undefined}
      quotationId={quote?.id}
    />
  );
}

export default function NewContractPage(props: PageProps<"/contracts/new">) {
  return (
    <>
      <PageHeader title="เพิ่มสัญญา" description="บันทึกรายละเอียดการใช้บริการตามสัญญา" />
      <Suspense>
        <NewContract {...props} />
      </Suspense>
    </>
  );
}
