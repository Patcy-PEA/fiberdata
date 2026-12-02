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
import { D, guaranteeAmount } from "@/lib/billing";
import { phasesToDraft } from "@/lib/contracts/draft";
import { getContract } from "@/lib/contracts/load-detail";
import { loadContractFormOptions, loadRevisionInputs } from "@/lib/contracts/load-form";
import { ONLY_LATEST } from "@/lib/contracts/save";
import { toDmyBE, type RevisionDraft } from "@/lib/contracts/validate";
import { editRevision } from "../../actions";

export const metadata: Metadata = { title: "แก้ไขข้อมูลสัญญา · Fiber Data" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** แก้ไขข้อมูลที่กรอกผิดของฉบับล่าสุด (?rev=n) — บันทึกในฉบับเดิม ไม่สร้างฉบับใหม่ */
async function Edit({ params, searchParams }: PageProps<"/contracts/[id]/edit">) {
  await connection();
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const [c, user] = await Promise.all([getContract(id), getCurrentUser()]);
  if (!c) notFound();
  const latest = c.revisions[0];
  if (!latest) notFound();
  const revisionNo = one(sp.rev) != null ? Number(one(sp.rev)) : latest.revisionNo;
  const r = c.revisions.find((x) => x.revisionNo === revisionNo);
  if (!r) notFound();
  const back = `/contracts/${c.id}?rev=${revisionNo}`;
  const label = revisionNo === 0 ? "ต้นฉบับ" : `ครั้งที่ ${revisionNo}`;

  const header = (
    <>
      <Link
        href={back}
        className="mb-2 inline-flex min-h-10 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronLeft className="size-4" aria-hidden="true" /> {c.contractNo}
      </Link>
      <PageHeader title={`แก้ไข ${c.contractNo} · ${label}`} description={`${c.customer.companyName} · แก้ข้อมูลที่กรอกไม่ตรงเอกสาร`} />
    </>
  );
  if (user.role !== "KBT")
    return (
      <>
        {header}
        <ReadOnly backHref={back} />
      </>
    );
  if (c.status === "CANCELLED")
    return (
      <>
        {header}
        <ReadOnly backHref={back} message="สัญญานี้ถูกยกเลิกแล้ว แก้ไขไม่ได้" />
      </>
    );
  if (revisionNo !== latest.revisionNo)
    return (
      <>
        {header}
        <ReadOnly backHref={back} message={ONLY_LATEST} />
      </>
    );

  const [options, inputs] = await Promise.all([loadContractFormOptions(), loadRevisionInputs(c.id)]);
  // หลักประกันเท่ากับ 10% ที่ระบบคำนวณ → เว้นว่างให้คำนวณใหม่ตามยอดที่แก้; กำหนดเองไว้ → คงค่าเดิม
  const auto = r.totalContractValue ? guaranteeAmount(D(r.totalContractValue)) : null;
  const initialRevision: RevisionDraft = {
    revisionType: r.revisionType,
    signedDate: toDmyBE(r.signedDate),
    documentRefs: r.documentRefs.join(", "),
    note: r.note ?? "",
    guaranteeAmount: r.guaranteeAmount && !(auto && D(r.guaranteeAmount).eq(auto)) ? D(r.guaranteeAmount).toString() : "",
    guarantees: r.guarantees.map((x) => ({ type: x.type, amount: x.amount, validFrom: toDmyBE(x.validFrom), validTo: x.validTo ? toDmyBE(x.validTo) : "", id: x.id, existing: x.files, noExpiry: !x.validTo, note: x.note ?? "" })),
    phases: phasesToDraft(r),
  };
  return (
    <>
      {header}
      <ContractForm
        mode="edit"
        action={editRevision.bind(null, c.id, revisionNo)}
        options={options}
        cancelHref={back}
        submitLabel="บันทึกการแก้ไขข้อมูล"
        revisionNo={revisionNo}
        previous={inputs.filter((x) => x.revisionNo < revisionNo)}
        initialRevision={initialRevision}
        customerId={c.customer.id}
      />
    </>
  );
}

export default function EditRevisionPage(props: PageProps<"/contracts/[id]/edit">) {
  return (
    <Suspense>
      <Edit {...props} />
    </Suspense>
  );
}
