import Link from "next/link";
import type { ServiceType } from "@/generated/prisma/enums";
import { formatBaht } from "@/lib/billing";
import { SERVICE_TYPE_LABEL } from "@/lib/contracts/labels";
import type { PhaseRow } from "@/lib/contracts/load-detail";
import type { changeSummary } from "@/lib/contracts/view";
import { cn } from "@/lib/utils";

const UNIT: Record<ServiceType, string> = {
  DARK_FIBER: "เส้นทาง",
  SUBMARINE: "เส้นทาง",
  OPGW: "เส้นทาง",
  WAVELENGTH: "เส้นทาง",
  BANDWIDTH: "เส้นทาง",
  SITE: "รายการ",
  CONDUIT: "เส้นทาง",
};

/** "19/02/2568" → "19/02/68" */
const dmyShort = (iso: string) => {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${String(Number(y) + 543).slice(-2)}`;
};

export function phaseLabel(p: Pick<PhaseRow, "phaseNo" | "effectiveStart" | "effectiveEnd">): string {
  const range = p.effectiveStart || p.effectiveEnd ? ` · ${p.effectiveStart ? dmyShort(p.effectiveStart) : "…"}–${p.effectiveEnd ? dmyShort(p.effectiveEnd) : "…"}` : "";
  return `ระยะที่ ${p.phaseNo}${range}`;
}

/** สิ่งที่เปลี่ยนจากครั้ง/ระยะก่อน (บรรทัดเดียว) + ปุ่มสลับระยะเมื่อฉบับมีหลายระยะ */
export function ChangeSummary({
  s,
  prevLabel,
  phases,
  selectedPhase,
  revisionNo,
  contractId,
}: {
  s: ReturnType<typeof changeSummary>;
  prevLabel: string;
  phases: PhaseRow[];
  selectedPhase: number;
  revisionNo: number;
  contractId: string;
}) {
  const sorted = [...phases].sort((a, b) => a.phaseNo - b.phaseNo);
  const parts = s
    ? [
        ...s.added.map((x) => ({ key: `+${x.serviceType}`, text: `+ ${SERVICE_TYPE_LABEL[x.serviceType]} ${x.count} ${UNIT[x.serviceType]}`, cls: "text-success" })),
        ...s.removed.map((x) => ({ key: `-${x.serviceType}`, text: `− ${SERVICE_TYPE_LABEL[x.serviceType]} ${x.count} ${UNIT[x.serviceType]}`, cls: "text-danger" })),
      ]
    : [];

  return (
    <div className="flex flex-col gap-3">
      {sorted.length > 1 && (
        <nav aria-label="เลือกระยะ" className="flex flex-wrap gap-2">
          {sorted.map((p) => {
            const on = p.phaseNo === selectedPhase;
            return (
              <Link
                key={p.id}
                href={`/contracts/${contractId}?rev=${revisionNo}&phase=${p.phaseNo}`}
                replace
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-10 items-center rounded-full border px-4 text-sm whitespace-nowrap tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary font-semibold text-white" : "border-input bg-surface text-ink hover:border-brand-purple/40",
                )}
              >
                {phaseLabel(p)}
              </Link>
            );
          })}
        </nav>
      )}
      {s && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-sm">
          <span className="text-ink-muted">เปลี่ยนจาก{prevLabel}</span>
          {parts.map((p) => (
            <span key={p.key} className={cn("font-medium", p.cls)}>
              {p.text}
            </span>
          ))}
          {s.monthly && (
            <span className="tabular-nums">
              ค่าบริการ {formatBaht(s.monthly.from)} → <span className="font-semibold text-primary">{formatBaht(s.monthly.to)}</span> บาท/เดือน
            </span>
          )}
          {!parts.length && !s.monthly && <span className="text-ink-muted">· รายการบริการและค่าบริการเท่าเดิม</span>}
        </p>
      )}
    </div>
  );
}
