import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { TruncatedName } from "@/components/customers/truncated-name";
import { formatBaht } from "@/lib/billing";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { QuotationListItem } from "@/lib/quotations/load";

const COLS = "lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_105px_175px_140px_105px_16px] lg:items-center lg:gap-3";

/** ป้ายสถานะรูปแบบเดียวกับป้ายสถานะสัญญา/บริษัท (h-6, text-xs) */
function StatusPill({ chip, label }: { chip: string; label: string }) {
  return (
    <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap", chip)}>
      {label}
    </span>
  );
}

export function QuotationList({ items, empty = "ยังไม่มีใบเสนอค่าบริการ" }: { items: QuotationListItem[]; empty?: string }) {
  if (!items.length)
    return (
      <div className="rounded-card border border-border bg-card px-6 py-14 text-center shadow-card">
        <p className="mb-1 text-lg font-semibold">{empty}</p>
        <p className="text-sm text-ink-muted">ใบเสนอที่บันทึกแล้วจะแสดงที่นี่ พร้อมปุ่มออกเอกสาร Word / PDF</p>
      </div>
    );
  return (
    <section aria-label="รายการใบเสนอค่าบริการ" className="overflow-hidden rounded-card border border-border bg-card shadow-card">
      <div className={`hidden border-b border-divider bg-[color-mix(in_oklch,var(--color-ink),white_95%)] px-5 py-3 text-[15px] font-medium text-ink-muted ${COLS}`}>
        <span>บริษัท</span>
        <span>ประเภทสัญญา</span>
        <span>เลขที่สัญญา</span>
        <span>ระยะเวลา</span>
        <span className="text-right">ค่าบริการ/เดือน</span>
        <span className="text-center">สถานะ</span>
        <span />
      </div>
      <ul className="divide-y divide-divider">
        {items.map((q) => (
          <li key={q.id}>
            <Link
              href={`/quotations/${q.id}`}
              className={`group relative flex flex-col gap-1.5 px-5 py-4 outline-none transition-colors hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset ${COLS}`}
            >
              <div className="min-w-0 pr-8 lg:pr-0">
                <p className="font-semibold text-primary">
                  <TruncatedName name={q.companyName} />
                </p>
              </div>
              <p className="min-w-0 text-sm">{q.docTitle}</p>
              <p className="truncate text-sm font-semibold">{q.docContractNo ?? <span className="font-normal text-ink-subtle">—</span>}</p>
              <div className="text-sm tabular-nums text-ink-muted">
                {q.effectiveStart || q.effectiveEnd ? (
                  <p className="whitespace-nowrap">
                    {formatDmyBE(q.effectiveStart)} – {formatDmyBE(q.effectiveEnd)}
                  </p>
                ) : (
                  <span className="text-ink-subtle">—</span>
                )}
              </div>
              <div className="text-sm tabular-nums lg:text-right">
                <p className="whitespace-nowrap">
                  {formatBaht(q.monthlyTotal)} <span className="text-ink-muted">บาท</span>
                </p>
                {q.phaseCount > 1 && <p className="text-xs text-ink-muted">{q.phaseCount} ระยะ</p>}
              </div>
              <div className="lg:text-center">
                {q.made ? <StatusPill chip="bg-success/10 text-success" label="จัดทำแล้ว" /> : <StatusPill chip="bg-brand-gold/15 text-ink" label="ยังไม่จัดทำ" />}
              </div>
              <ChevronRight className="absolute top-4 right-5 size-5 text-ink-subtle lg:static" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
