import { ArrowRight, FileText } from "lucide-react";
import { formatBaht } from "@/lib/billing";
import { guaranteeReference } from "@/lib/contracts/detail";
import type { ContractDetail, DocumentRow, HistoryRow } from "@/lib/contracts/load-detail";
import { DOCUMENT_KIND_LABEL, GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import { auditValue, ENTITY_LABEL, FIELD_LABEL } from "@/lib/dashboard/format";
import { formatDateTimeBE, formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Baht, Empty, EmptyState, Info, pill, Section } from "./bits";

/** หลักประกัน 10% ของมูลค่าทั้งสัญญา (REQUIREMENTS §5) — revision ใหม่คำนวณใหม่ */
export function Guarantee({ c, scheduleTotal }: { c: ContractDetail; scheduleTotal: string | null }) {
  const latest = c.revisions[0];
  const base = latest?.totalContractValue ?? scheduleTotal;
  const ref = base ? guaranteeReference(base) : null;
  const diff = ref && c.guaranteeAmount ? ref.minus(c.guaranteeAmount) : null;
  const eLg = c.documents.filter((d) => d.kind === "E_LG");

  return (
    <div className="flex flex-col gap-5">
      <Section id="guarantee-title" title="หลักประกันสัญญา" subtitle="10% ของมูลค่าทั้งสัญญา · คำนวณใหม่ทุกครั้งที่แก้ไขสัญญา">
        <dl className="grid gap-x-6 gap-y-4 px-5 py-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
          <Info label="ประเภท">{c.guaranteeType ? GUARANTEE_TYPE_LABEL[c.guaranteeType] : <Empty />}</Info>
          <Info label="จำนวนเงินหลักประกันปัจจุบัน">{c.guaranteeAmount ? <Baht value={c.guaranteeAmount} strong /> : <Empty />}</Info>
          <Info label="10% ของมูลค่าทั้งสัญญา (ปัดขึ้นเป็นบาท)">
            {ref ? (
              <>
                <Baht value={ref} />
                <span className="block text-sm text-ink-muted">
                  จากมูลค่า {formatBaht(base!)} บาท{latest?.totalContractValue ? " ตามเอกสาร" : " ตามตารางค่าบริการ"}
                </span>
              </>
            ) : (
              <Empty>คำนวณไม่ได้ — ไม่มีมูลค่าทั้งสัญญา</Empty>
            )}
          </Info>
        </dl>
        {diff && !diff.isZero() && (
          <p className="border-t border-divider bg-brand-gold/10 px-5 py-3 text-sm sm:px-6">
            หลักประกันปัจจุบัน{diff.isPositive() ? "น้อยกว่า" : "มากกว่า"} 10% ของมูลค่าทั้งสัญญา{" "}
            <span className="font-semibold tabular-nums">{formatBaht(diff.abs())}</span> บาท — ตรวจสอบกับเอกสาร e-LG
          </p>
        )}
      </Section>

      <Section id="guarantee-history-title" title="หลักประกันตามการแก้ไขแต่ละครั้ง">
        <ul className="divide-y divide-divider">
          {c.revisions.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-3 text-sm">
              <span>
                <span className="font-medium">{r.revisionNo === 0 ? "ต้นฉบับ" : `ครั้งที่ ${r.revisionNo}`}</span>
                {r.signedDate && <span className="text-ink-muted tabular-nums"> · {formatDmyBE(r.signedDate)}</span>}
                {r.totalContractValue && <span className="text-ink-muted tabular-nums"> · มูลค่า {formatBaht(r.totalContractValue)} บาท</span>}
              </span>
              {r.guaranteeAmount ? <Baht value={r.guaranteeAmount} strong /> : <span className="text-ink-subtle">ไม่ระบุ</span>}
            </li>
          ))}
        </ul>
        <p className="border-t border-divider px-5 py-3 text-sm text-ink-muted">
          ไฟล์ e-LG ที่แนบ: {eLg.length ? eLg.map((d) => d.fileName).join(", ") : "ยังไม่มี"}
        </p>
      </Section>
    </div>
  );
}

export function Documents({ rows }: { rows: DocumentRow[] }) {
  return (
    <Section id="documents-title" title="เอกสาร" subtitle="ไฟล์สัญญา ผนวก e-LG และจดหมายที่ผูกกับสัญญานี้">
      {rows.length === 0 ? (
        <EmptyState>ยังไม่มีเอกสารแนบ — การอัปโหลดไฟล์สัญญาจะเพิ่มในหน้าเอกสาร</EmptyState>
      ) : (
        <ul className="divide-y divide-divider">
          {rows.map((d) => (
            <li key={d.id} className="flex items-start gap-3 px-5 py-3.5">
              <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-control bg-brand-purple-tint text-primary">
                <FileText className="size-4" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{d.title ?? d.fileName}</p>
                <p className="text-sm text-ink-muted">
                  {[
                    DOCUMENT_KIND_LABEL[d.kind as keyof typeof DOCUMENT_KIND_LABEL] + (d.annexNo ? ` ${d.annexNo}` : ""),
                    d.revisionNo != null && (d.revisionNo === 0 ? "ต้นฉบับ" : `ครั้งที่ ${d.revisionNo}`),
                    `อัปโหลด ${formatDateTimeBE(d.uploadedAt)} โดย ${d.uploadedBy}`,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function History({ rows }: { rows: HistoryRow[] }) {
  return (
    <Section id="history-title" title="ประวัติการแก้ไข" subtitle="จาก audit log (append-only) ของสัญญา การแก้ไข ระยะ และรายการบริการ · 50 รายการล่าสุด">
      {rows.length === 0 ? (
        <EmptyState>ยังไม่มีประวัติการแก้ไขในระบบ</EmptyState>
      ) : (
        <ul className="divide-y divide-divider">
          {rows.map((h) => {
            const created = !h.field && h.oldValue == null;
            const entity = ENTITY_LABEL[h.entity] ?? h.entity;
            return (
              <li key={h.id} className="px-5 py-3.5">
                <p className="text-sm">
                  <span className={cn(pill, "mr-2 bg-brand-purple-tint text-primary")}>{entity}</span>
                  <span className="font-medium">{created ? "สร้างข้อมูล" : h.field ? (FIELD_LABEL[h.field] ?? h.field) : "แก้ไขข้อมูล"}</span>
                </p>
                {!created && h.field && (
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm break-all">
                    <span className="text-ink-muted line-through">{auditValue(h.oldValue)}</span>
                    <ArrowRight className="size-3.5 shrink-0 text-ink-subtle" aria-label="เป็น" />
                    <span>{auditValue(h.newValue)}</span>
                  </p>
                )}
                {h.reason && <p className="mt-1 text-sm text-ink-muted">เหตุผล: {h.reason}</p>}
                <p className="mt-1 text-xs text-ink-subtle">
                  {h.actor} · {formatDateTimeBE(h.at)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
