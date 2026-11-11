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
import { phasesToDraft, sharedWithDraft } from "@/lib/contracts/draft";
import { getContract } from "@/lib/contracts/load-detail";
import { loadContractFormOptions, loadRevisionInputs } from "@/lib/contracts/load-form";
import { reviseContract } from "../../actions";

export const metadata: Metadata = { title: "แก้ไขสัญญา · Fiber Data" };

async function Revise({ params }: PageProps<"/contracts/[id]/revise">) {
  await connection();
  const { id } = await params;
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
      <PageHeader title={`แก้ไขสัญญา ${c.contractNo}`} description={`${c.customer.companyName} · ตั้งต้นจากรายการของครั้งล่าสุด`} />
    </>
  );
  if (user.role !== "KBT") return (<>{header}<ReadOnly backHref={back} /></>);
  if (c.status === "CANCELLED") return (<>{header}<ReadOnly backHref={back} message="สัญญานี้ถูกยกเลิกแล้ว แก้ไขไม่ได้" /></>);

  const [options, previous] = await Promise.all([loadContractFormOptions(), loadRevisionInputs(c.id)]);
  const latest = c.revisions[0];
  return (
    <>
      {header}
      <ContractForm
        mode="revise"
        action={reviseContract.bind(null, c.id)}
        options={options}
        cancelHref={back}
        submitLabel="บันทึกการแก้ไข"
        nextRevisionNo={(latest?.revisionNo ?? -1) + 1}
        previous={previous}
        initialPhases={latest ? phasesToDraft(latest) : []}
        initialSharedWith={latest ? sharedWithDraft(latest) : []}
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
