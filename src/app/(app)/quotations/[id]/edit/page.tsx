import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReadOnly } from "@/components/contracts/form/read-only";
import { QuotationForm } from "@/components/quotations/quotation-form";
import { PageHeader } from "@/components/shell/page-header";
import { getCurrentUser } from "@/lib/auth";
import { loadContractFormOptions } from "@/lib/contracts/load-form";
import { loadBaseContract, loadContractChoices } from "@/lib/quotations/base-contract";
import { toDmyBE } from "@/lib/contracts/validate";
import { isQuotationMade, loadQuotation } from "@/lib/quotations/load";
import { draftToContractPhases } from "@/lib/quotations/to-contract";
import { saveQuotation } from "../../actions";

export const metadata: Metadata = { title: "แก้ไขใบเสนอค่าบริการ · Fiber Data" };

async function EditQuotation({ params }: PageProps<"/quotations/[id]/edit">) {
  await connection();
  const { id } = await params;
  const user = await getCurrentUser();
  if (user.role !== "KBT") return <ReadOnly backHref={`/quotations/${id}`} message="การสร้างหรือแก้ไขใบเสนอทำได้เฉพาะ กบท." />;
  const [options, contracts, q] = await Promise.all([loadContractFormOptions(), loadContractChoices(), loadQuotation(id)]);
  if (!q) notFound();
  if (await isQuotationMade(id)) return <ReadOnly backHref={`/quotations/${id}`} message="ใบเสนอนี้จัดทำเป็นสัญญาแล้ว แก้ไขไม่ได้" />;
  const initialBase = q.baseContractId ? await loadBaseContract(q.baseContractId) : null;
  return (
    <QuotationForm
      options={options}
      contracts={contracts}
      initialBase={initialBase}
      initial={{
        customerId: q.customerId,
        letterNo: q.letterNo ?? "",
        letterDate: toDmyBE(q.letterDate),
        enclosureNo: String(q.enclosureNo),
        note: q.note ?? "",
        revisionType: q.revisionType,
        baseContractId: q.baseContractId ?? "",
        contractEnd: toDmyBE(q.contractEnd),
        phases: draftToContractPhases(q.phases).map((p, i) => ({ ...p, sectionNotes: q.phases[i].sectionNotes })),
      }}
      action={saveQuotation.bind(null, id)}
      cancelHref={`/quotations/${id}`}
    />
  );
}

export default function EditQuotationPage(props: PageProps<"/quotations/[id]/edit">) {
  return (
    <>
      <PageHeader title="แก้ไขใบเสนอค่าบริการ" description="ใบเสนอยังไม่ใช่สัญญา — แก้ทับได้ ระบบบันทึกค่าเดิมลงประวัติ" />
      <Suspense>
        <EditQuotation {...props} />
      </Suspense>
    </>
  );
}
