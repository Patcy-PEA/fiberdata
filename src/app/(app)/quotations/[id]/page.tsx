import { Calculator, FilePlus2, Pencil, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { SegmentFiles } from "@/components/fiber/segment-files";
import { DocPreview } from "@/components/quotations/doc-preview";
import { DownloadMenu } from "@/components/quotations/download-menu";
import { ChangeSummary } from "@/components/quotations/change-summary";
import { GuaranteeCard } from "@/components/quotations/guarantee-card";
import { PageHeader } from "@/components/shell/page-header";
import { buttonVariants } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth";
import { formatBaht } from "@/lib/billing";
import { db } from "@/lib/db";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { REVISION_TYPE_LABEL } from "@/lib/contracts/labels";
import { loadBaseContract } from "@/lib/quotations/base-contract";
import { diffServices } from "@/lib/quotations/diff";
import { computePhase, lineAmount } from "@/lib/contracts/validate";
import { buildQuotationDoc } from "@/lib/quotations/document";
import { summarizeGuarantee } from "@/lib/quotations/guarantee";
import { loadQuotation, loadQuotationSlot } from "@/lib/quotations/load";
import { attachQuotationFiles, deleteQuotation, deleteQuotationFile, updateQuotationFile } from "../actions";

export const metadata: Metadata = { title: "ใบเสนอค่าบริการ · Fiber Data" };

async function Detail({ params }: PageProps<"/quotations/[id]">) {
  await connection();
  const { id } = await params;
  const [q, user, stored] = await Promise.all([loadQuotation(id), getCurrentUser(), db.quotation.findUnique({ where: { id }, select: { billingStartMonth: true } })]);
  if (!q) notFound();
  const kbt = user.role === "KBT";
  const doc = buildQuotationDoc(q, q.partnerNames);
  const isNew = q.revisionType === "ORIGINAL";
  const base = !isNew && q.baseContractId ? await loadBaseContract(q.baseContractId) : null;
  // ครั้งที่ของใบเสนอนี้: ถ้าจัดทำแล้วใช้ครั้งที่นั้น (ตรงกับหน้ารายการ) ไม่งั้นใช้ครั้งถัดไปของสัญญา
  const slot = base ? await loadQuotationSlot(q.id) : null;
  const madeNo = slot?.made ? slot.no : null;
  const made = !!q.contractId || !!slot?.made;
  const revNo = madeNo ?? base?.nextRevisionNo ?? 0;
  const guarantee = summarizeGuarantee({
    phases: q.phases.map((p) => ({ start: p.effectiveStart, end: p.effectiveEnd, monthlyTotal: String(p.monthlyTotal) })),
    contractEnd: q.contractEnd,
    // ฉบับนี้จัดทำแล้ว → ตัดฉบับนี้และฉบับหลังจากนั้นออกจากสัญญาเดิม ไม่ให้นับซ้ำ
    base: base ? { endDate: base.endDate, revisions: madeNo ? base.revisions.filter((r) => r.revisionNo < madeNo) : base.revisions, guaranteeAmount: base.guaranteeAmount } : null,
    nextRevisionNo: revNo,
  });
  const changes =
    base?.current && q.phases.length
      ? q.phases.map((p, i) => {
          // ระยะแรกเทียบกับสัญญาเดิม; ระยะถัดไปเทียบกับระยะก่อนหน้าของใบเสนอนี้
          const prev = i > 0 ? q.phases[i - 1] : null;
          const toLine = (l: (typeof p.lines)[number]) => ({ serviceType: l.serviceType, origin: l.origin, destination: l.destination ?? "", quantity: String(l.quantity), amount: String(l.monthlyAmount) });
          const before = prev
            ? { lines: prev.lines.map(toLine), total: String(prev.monthlyTotal) }
            : { lines: base.current!.phase.lines.map((l) => ({ serviceType: l.serviceType, origin: l.origin, destination: l.destination, quantity: l.quantity, amount: (lineAmount(l) ?? 0).toString() })), total: computePhase(base.current!.phase.lines).total.toString() };
          return {
            title: q.phases.length > 1 ? `ระยะที่ ${i + 1}` : null,
            against: prev ? `ระยะที่ ${i}` : null,
            diff: diffServices(before.lines, p.lines.map(toLine), { before: before.total, after: String(p.monthlyTotal) }),
          };
        })
      : null;

  return (
    <>
      <PageHeader
        title={q.companyName}
        description={
          <>
            ใบเสนอรายละเอียดค่าบริการ ·{" "}
            {isNew ? (
              "เพื่อจัดทำสัญญาใหม่"
            ) : (
              <>
                {REVISION_TYPE_LABEL[q.revisionType]} ของสัญญา{" "}
                {q.baseContractNo ?? "—"}
                {base ? ` (ครั้งที่ ${revNo})` : ""}
              </>
            )}
            {q.letterNo ? ` · หนังสือ ${q.letterNo}` : ""}
            {q.letterDate ? ` ลงวันที่ ${formatDmyBE(q.letterDate)}` : ""}
          </>
        }
      />
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <DownloadMenu id={q.id} />
        <Link href={`/quotations/${q.id}/calc`} className={buttonVariants({ variant: "outline", size: "lg" })}>
          <Calculator aria-hidden="true" /> {stored?.billingStartMonth ? "ตารางคำนวณค่าบริการ" : "เพิ่มตารางคำนวณค่าบริการ"}
        </Link>
        {q.contractId ? (
          <Link href={`/contracts/${q.contractId}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
            ทำสัญญาแล้ว: {q.contractNo}
          </Link>
        ) : slot?.made ? (
          <Link href={`/contracts/${slot.made.contractId}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
            จัดทำแล้ว: {q.revisionType === "ATTACHMENT_CHANGE" ? "เอกสารแนบท้าย" : "ข้อตกลงแก้ไข"} ครั้งที่ {slot.no} · {slot.made.contractNo}
          </Link>
        ) : (
          kbt &&
          (isNew ? (
            <Link href={`/contracts/new?quotation=${q.id}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              <FilePlus2 aria-hidden="true" /> สร้างสัญญาจากใบเสนอ
            </Link>
          ) : (
            q.baseContractId && (
              <Link href={`/contracts/${q.baseContractId}/revise?quotation=${q.id}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
                <FilePlus2 aria-hidden="true" /> เพิ่ม{q.revisionType === "ATTACHMENT_CHANGE" ? "เอกสารแนบท้าย" : "ข้อตกลงแก้ไข"}ในสัญญา
              </Link>
            )
          ))
        )}
        {kbt && (
          <div className="ml-auto flex items-center gap-2">
            {made ? (
              <button type="button" disabled title="จัดทำเป็นสัญญาแล้ว แก้ไขไม่ได้" className={buttonVariants({ variant: "outline", size: "lg" })}>
                <Pencil aria-hidden="true" /> แก้ไข
              </button>
            ) : (
              <Link href={`/quotations/${q.id}/edit`} className={buttonVariants({ variant: "outline", size: "lg" })}>
                <Pencil aria-hidden="true" /> แก้ไข
              </Link>
            )}
            <ConfirmDelete
              action={deleteQuotation.bind(null, q.id)}
              title="ลบใบเสนอนี้?"
              description={q.contractId ? "สัญญาที่สร้างจากใบเสนอนี้ยังอยู่ครบ — ลบเฉพาะใบเสนอ" : "ลบใบเสนอและรายการทั้งหมด ระบบเก็บค่าเดิมไว้ในประวัติ"}
              trigger={
                <>
                  <Trash2 aria-hidden="true" /> ลบ
                </>
              }
              triggerClassName={cn(buttonVariants({ variant: "outline", size: "lg" }), "border-danger/40 bg-danger/5 text-danger hover:bg-danger/10 hover:text-danger")}
            />
          </div>
        )}
      </div>
      {q.phases.length > 1 || (
        <p className="mb-4 text-ink-muted">
          ค่าบริการ <span className="font-semibold text-primary tabular-nums">{formatBaht(q.phases[0].monthlyTotal)}</span> บาทต่อเดือน (ไม่รวมภาษีมูลค่าเพิ่ม)
        </p>
      )}
      <div className="mb-4">
        <GuaranteeCard summary={guarantee} base={base ? { contractNo: base.contractNo, nextRevisionNo: revNo } : null} />
      </div>
      {changes && base && (
        <div className="mb-4">
          <ChangeSummary rows={changes} contractNo={base.contractNo} contractId={base.id} baseLabel={base.current!.label} />
        </div>
      )}
      <DocPreview doc={doc} />
      <div className="mt-6">
        <SegmentFiles
          route={q.companyName}
          files={q.files}
          canEdit={kbt}
          multiple
          subject="ใบเสนอ"
          actions={{ attach: attachQuotationFiles.bind(null, q.id), update: updateQuotationFile.bind(null, q.id), remove: deleteQuotationFile.bind(null, q.id) }}
        />
      </div>
    </>
  );
}

export default function QuotationPage(props: PageProps<"/quotations/[id]">) {
  return (
    <Suspense>
      <Detail {...props} />
    </Suspense>
  );
}
