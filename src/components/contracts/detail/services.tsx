import Link from "next/link";
import { D, formatBaht, sum } from "@/lib/billing";
import type { LineItemRow, RevisionRow } from "@/lib/contracts/load-detail";
import { CABLE_LABEL, QUANTITY_UNIT_LABEL, REVISION_TYPE_LABEL } from "@/lib/contracts/labels";
import { cn } from "@/lib/utils";
import { ServiceChip } from "../badges";
import { Baht, EmptyState, Section, termLabel } from "./bits";

const num = (v: string, max = 3) => Number(v).toLocaleString("en-US", { maximumFractionDigits: max });

function Quantity({ l }: { l: LineItemRow }) {
  if (!l.quantity) return <span className="text-ink-subtle">—</span>;
  const unit = l.quantityUnit ? QUANTITY_UNIT_LABEL[l.quantityUnit as keyof typeof QUANTITY_UNIT_LABEL] : "";
  return (
    <span className="tabular-nums">
      {num(l.quantity, 2)} {unit}
      {l.circuitCount && l.circuitCount > 1 && <span className="text-ink-muted"> × {l.circuitCount} วงจร</span>}
    </span>
  );
}

function LineTable({ items }: { items: LineItemRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-brand-purple-soft text-ink-muted">
          <tr className="text-left">
            <th scope="col" className="w-10 px-5 py-2.5 font-medium whitespace-nowrap">ที่</th>
            <th scope="col" className="px-3 py-2.5 font-medium whitespace-nowrap">บริการ / เส้นทาง</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">จำนวน</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">ระยะทาง</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium whitespace-nowrap">อัตรา (บาท)</th>
            <th scope="col" className="px-5 py-2.5 text-right font-medium whitespace-nowrap">ค่าบริการ/เดือน (บาท)</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider">
          {items.map((l) => (
            <tr key={l.id} className="align-top">
              <td className="px-5 py-3 text-ink-muted tabular-nums">{l.lineNo}</td>
              <td className="px-3 py-3">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <ServiceChip type={l.serviceType} />
                  {l.cableType && l.cableType !== l.serviceType && <span className="text-xs text-ink-muted">{CABLE_LABEL[l.cableType as keyof typeof CABLE_LABEL]}</span>}
                </div>
                <p className="mt-1 text-base break-words">
                  {l.origin}
                  {l.destination && (
                    <>
                      {" "}
                      <span className="text-ink-subtle">→</span> {l.destination}
                    </>
                  )}
                </p>
                {(l.coreNumbers.length > 0 || l.shareRatio || l.note) && (
                  <p className="mt-0.5 text-sm text-ink-muted">
                    {[
                      l.coreNumbers.length > 0 && `core ${l.coreNumbers.join(", ")}`,
                      l.shareRatio && `ใช้ร่วม ${D(l.shareRatio).times(100).toDecimalPlaces(2).toString()}%`,
                      l.note,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </td>
              <td className="px-3 py-3 text-right whitespace-nowrap">
                <Quantity l={l} />
              </td>
              <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{l.distanceKm ? `${num(l.distanceKm)} km` : <span className="text-ink-subtle">—</span>}</td>
              <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums">{l.rate ? formatBaht(l.rate) : <span className="text-ink-subtle">—</span>}</td>
              <td className="px-5 py-3 text-right font-semibold whitespace-nowrap text-primary tabular-nums">{formatBaht(l.monthlyAmount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** ยอดรวมระยะ = ตามสัญญา; ถ้าต่างจากผลรวมรายการ (เช่น ค่าบำรุงรักษาเพิ่มขั้นต่ำ ADSS) แจ้งส่วนต่าง */
function PhaseFooter({ items, total }: { items: LineItemRow[]; total: string }) {
  const diff = D(total).minus(sum(items.map((l) => l.monthlyAmount)));
  return (
    <p className="border-t border-divider px-5 py-3 text-sm text-ink-muted">
      {items.length} รายการ · ยอดรวมต่อเดือนตามสัญญา ไม่รวม VAT
      {!diff.isZero() && items.length > 0 && (
        <>
          {" "}
          · ต่างจากผลรวมรายการ <span className="tabular-nums">{formatBaht(diff)}</span> บาท (เช่น ค่าบำรุงรักษาเพิ่มกรณีขั้นต่ำ ADSS)
        </>
      )}
    </p>
  );
}

/** แท็บรายการบริการ — เลือกดูการแก้ไขครั้งใดก็ได้ (?rev=) ค่าเริ่มต้น = ครั้งล่าสุด */
export function Services({ contractId, revisions, rev }: { contractId: string; revisions: RevisionRow[]; rev: RevisionRow | undefined }) {
  if (!rev) {
    return (
      <Section id="services-title" title="รายการบริการ">
        <EmptyState>สัญญานี้ยังไม่มีรายการบริการ</EmptyState>
      </Section>
    );
  }
  const latest = revisions[0]?.revisionNo;

  return (
    <div className="flex flex-col gap-5">
      {revisions.length > 1 && (
        <nav aria-label="เลือกครั้งของสัญญา" className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-ink-muted">ดูรายการของ</span>
          {revisions.map((r) => {
            const on = r.revisionNo === rev.revisionNo;
            return (
              <Link
                key={r.id}
                href={`/contracts/${contractId}?tab=services&rev=${r.revisionNo}`}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-9 items-center rounded-full border px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary font-semibold text-white" : "border-input bg-surface text-ink hover:border-brand-purple/40",
                )}
              >
                {r.revisionNo === 0 ? "ต้นฉบับ" : `ครั้งที่ ${r.revisionNo}`}
                {r.revisionNo === latest && <span className={cn("ml-1.5 text-xs", on ? "text-white/80" : "text-ink-muted")}>(ล่าสุด)</span>}
              </Link>
            );
          })}
        </nav>
      )}

      {rev.phases.length === 0 && (
        <Section id="services-title" title="รายการบริการ">
          <EmptyState>การแก้ไขครั้งนี้ไม่มีรายการบริการ</EmptyState>
        </Section>
      )}

      {rev.phases.map((p) => (
        <Section
          key={p.id}
          id={`phase-${p.phaseNo}`}
          title={rev.phases.length > 1 ? `ระยะที่ ${p.phaseNo}` : "รายการบริการ"}
          subtitle={
            <>
              {rev.revisionNo === 0 ? REVISION_TYPE_LABEL.ORIGINAL : `ครั้งที่ ${rev.revisionNo} · ${REVISION_TYPE_LABEL[rev.revisionType]}`} ·{" "}
              <span className="tabular-nums">{termLabel(p.effectiveStart, p.effectiveEnd, "ไม่ระบุช่วงเวลา")}</span>
            </>
          }
          actions={
            <p className="text-right text-base">
              <Baht value={p.monthlyTotal} per="/เดือน" strong />
            </p>
          }
        >
          {p.lineItems.length ? <LineTable items={p.lineItems} /> : <EmptyState>ระยะนี้ไม่มีรายการบริการ</EmptyState>}
          <PhaseFooter items={p.lineItems} total={p.monthlyTotal} />
        </Section>
      ))}
    </div>
  );
}
