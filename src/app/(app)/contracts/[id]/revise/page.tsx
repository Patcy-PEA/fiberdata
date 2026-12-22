import { ChevronLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ContractForm } from "@/components/contracts/form/contract-form";
import { ReadOnly } from "@/components/contracts/form/read-only";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { phasesToDraft } from "@/lib/contracts/draft";
import { getContract } from "@/lib/contracts/load-detail";
import { loadContractFormOptions, loadRevisionInputs } from "@/lib/contracts/load-form";
import { loadQuotation } from "@/lib/quotations/load";
import { draftToContractPhases } from "@/lib/quotations/to-contract";
import { reviseContract } from "../../actions";

export const metadata: Metadata = { title: "เพิ่มเอกสารการเปลี่ยนแปลง · Fiber Data" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

async function Revise({ params, searchParams }: PageProps<"/contracts/[id]/revise">) {
  await connection();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [c, user] = await Promise.all([getContract(id), getCurrentUser()]);
  if (!c) notFound();
  const back = `/contracts/${c.id}`;

  const header = (
    <>
      <Link
        href={back}
        className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> {c.contractNo}
      </Link>
      <PageHeader title={`เพิ่มเอกสารการเปลี่ยนแปลง ${c.contractNo}`} description={`${c.customer.companyName} · ตั้งต้นจากรายการของครั้งล่าสุด (หรือจากใบเสนอถ้าเปิดจากใบเสนอ)`} />
    </>
  );
  if (user.role !== "KBT") return (<>{header}<ReadOnly backHref={back} /></>);
  if (c.status === "CANCELLED") return (<>{header}<ReadOnly backHref={back} message="สัญญานี้ถูกยกเลิกแล้ว แก้ไขไม่ได้" /></>);

  const [options, previous] = await Promise.all([loadContractFormOptions(), loadRevisionInputs(c.id)]);
  const latest = c.revisions[0];
  // เปิดจากใบเสนอ (?quotation=) ที่เสนอแก้ไขสัญญานี้ → นำรายการของใบเสนอมาตั้งต้นแทนรายการครั้งล่าสุด
  const qid = one(sp.quotation);
  const quote = qid ? await loadQuotation(qid) : null;
  const fromQuote = quote && quote.baseContractId === c.id && quote.revisionType !== "ORIGINAL" ? quote : null;
  return (
    <>
      {header}
      <ContractForm
        mode="revise"
        action={reviseContract.bind(null, c.id)}
        options={options}
        cancelHref={back}
        submitLabel="บันทึกเอกสารการเปลี่ยนแปลง"
        nextRevisionNo={(latest?.revisionNo ?? -1) + 1}
        previous={previous}
        initialPhases={fromQuote ? draftToContractPhases(fromQuote.phases) : latest ? phasesToDraft(latest) : []}
        initialRevisionType={fromQuote ? (fromQuote.revisionType as "AMENDMENT" | "ATTACHMENT_CHANGE") : undefined}
        customerId={c.customer.id}
      />
    </>
  );
}

export default function RevisePage(props: PageProps<"/contracts/[id]/revise">) {
  return (
    <Suspense>
      <Revise {...props} />
    </Suspense>
  );
}
