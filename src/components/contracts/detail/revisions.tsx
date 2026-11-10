import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { RevisionType } from "@/generated/prisma/enums";
import type { RevisionRow } from "@/lib/contracts/load-detail";
import { REVISION_TYPE_LABEL } from "@/lib/contracts/labels";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Baht, EmptyState, pill, Section, termLabel } from "./bits";

const TYPE_TONE: Record<RevisionType, string> = {
  ORIGINAL: "bg-primary text-white",
  AMENDMENT: "bg-brand-purple-tint text-primary",
  ATTACHMENT_CHANGE: "bg-brand-gold/15 text-primary",
};

const DOT_TONE: Record<RevisionType, string> = {
  ORIGINAL: "bg-primary",
  AMENDMENT: "bg-brand-purple",
  ATTACHMENT_CHANGE: "bg-brand-gold",
};

/** timeline ครั้งที่ต่อเนื่อง (ล่าสุดอยู่บน) — badge ประเภท + ระยะย่อย */
export function Revisions({ contractId, revisions }: { contractId: string; revisions: RevisionRow[] }) {
  const nos = new Set(revisions.map((r) => r.revisionNo));
  const max = revisions[0]?.revisionNo ?? 0;
  const missing = Array.from({ length: max }, (_, i) => i).filter((n) => !nos.has(n));

  return (
    <Section
      id="revisions-title"
      title="ข้อตกลงแก้ไขและเอกสารแนบท้าย"
      subtitle={`${revisions.length} ครั้งในระบบ · นับครั้งต่อเนื่องข้ามประเภท (ครั้งที่ 0 = สัญญาต้นฉบับ)`}
    >
      {revisions.length === 0 ? (
        <EmptyState>ยังไม่มีข้อมูลการแก้ไข</EmptyState>
      ) : (
        <ol className="px-5 py-5 sm:px-6">
          {revisions.map((r, i) => (
            <li key={r.id} className="relative flex gap-4 pb-6 last:pb-0">
              {/* เส้นเชื่อม timeline */}
              {i < revisions.length - 1 && <span aria-hidden="true" className="absolute top-6 bottom-0 left-[11px] w-0.5 bg-divider" />}
              <span aria-hidden="true" className="relative mt-1 flex size-6 shrink-0 items-center justify-center rounded-full bg-card ring-2 ring-divider">
                <span className={cn("size-2.5 rounded-full", DOT_TONE[r.revisionType])} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <h3 className="text-base font-semibold text-primary">{r.revisionNo === 0 ? "ครั้งที่ 0 · ต้นฉบับ" : `ครั้งที่ ${r.revisionNo}`}</h3>
                  <span className={cn(pill, TYPE_TONE[r.revisionType])}>{REVISION_TYPE_LABEL[r.revisionType]}</span>
                  {i === 0 && <span className={cn(pill, "bg-success/10 text-success")}>มีผลล่าสุด</span>}
                </div>
                <p className="mt-1 text-sm text-ink-muted">
                  {r.signedDate ? <span className="tabular-nums">ลงนาม/ยืนยัน {formatDmyBE(r.signedDate)}</span> : "ไม่ระบุวันที่ลงนาม"}
                  {r.documentRefs.length > 0 && <> · อ้างอิง {r.documentRefs.join(", ")}</>}
                </p>

                <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-ink-muted">มูลค่าทั้งสัญญา</dt>
                    <dd>{r.totalContractValue ? <Baht value={r.totalContractValue} /> : <span className="text-ink-subtle">ไม่ระบุ</span>}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">หลักประกัน</dt>
                    <dd>{r.guaranteeAmount ? <Baht value={r.guaranteeAmount} /> : <span className="text-ink-subtle">ไม่ระบุ</span>}</dd>
                  </div>
                </dl>

                {r.phases.length > 0 && (
                  <ul className="mt-3 divide-y divide-divider rounded-control border border-divider">
                    {r.phases.map((p) => (
                      <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3.5 py-2.5 text-sm">
                        <span>
                          <span className="font-medium">ระยะที่ {p.phaseNo}</span>{" "}
                          <span className="text-ink-muted tabular-nums">{termLabel(p.effectiveStart, p.effectiveEnd, "ไม่ระบุช่วงเวลา")}</span>
                          <span className="text-ink-muted"> · {p.lineItems.length} รายการ</span>
                        </span>
                        <Baht value={p.monthlyTotal} per="/เดือน" strong />
                      </li>
                    ))}
                  </ul>
                )}
                {r.note && <p className="mt-2 text-sm whitespace-pre-line text-ink-muted">{r.note}</p>}

                <Link
                  href={`/contracts/${contractId}?tab=services&rev=${r.revisionNo}`}
                  className="mt-2 inline-flex min-h-9 items-center gap-1 rounded-control px-1.5 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
                >
                  ดูรายการบริการครั้งนี้ <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              </div>
            </li>
          ))}
        </ol>
      )}
      {missing.length > 0 && (
        <p className="border-t border-divider px-5 py-3 text-sm text-ink-muted sm:px-6">
          ยังไม่ได้นำเข้า: ครั้งที่ {missing.join(", ")}
        </p>
      )}
    </Section>
  );
}
