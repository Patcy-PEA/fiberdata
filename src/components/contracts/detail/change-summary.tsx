import Link from "next/link";
import type { ServiceType } from "@/generated/prisma/enums";
import { D, formatBaht } from "@/lib/billing";
import { SERVICE_TYPE_LABEL } from "@/lib/contracts/labels";
import type { PhaseRow } from "@/lib/contracts/load-detail";
import type { changeSummary } from "@/lib/contracts/view";
import { cn } from "@/lib/utils";

const UNIT: Record<ServiceType, string> = {
  DARK_FIBER: "เส้นทาง",
  SUBMARINE: "เส้นทาง",
  OPGW: "เส้นทาง",
  WAVELENGTH: "เส้นทาง",
  BANDWIDTH: "วงจร",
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
        <div className="flex flex-col gap-1.5 px-1 text-sm">
          <p className="font-semibold text-ink-muted underline underline-offset-4">เทียบกับ{prevLabel}</p>
          {s.added.length > 0 && (
            <p>
              <span className="font-medium text-success">เพิ่ม</span> {s.added.map((x) => `${SERVICE_TYPE_LABEL[x.serviceType]} ${x.count} ${UNIT[x.serviceType]}`).join(" · ")}
            </p>
          )}
          {s.removed.length > 0 && (
            <p>
              <span className="font-medium text-danger">ลด</span> {s.removed.map((x) => `${SERVICE_TYPE_LABEL[x.serviceType]} ${x.count} ${UNIT[x.serviceType]}`).join(" · ")}
            </p>
          )}
          {s.changed.length > 0 && (
            <ul className="flex flex-col gap-1">
              {s.changed.map((c, i) => (
                <li key={i}>
                  {(() => {
                    const up = c.deltas.every((d) => d.to > d.from);
                    const down = c.deltas.every((d) => d.to < d.from);
                    const tag = up ? "เพิ่มขึ้น" : down ? "ลดลง" : "แก้ไข";
                    return <span className={cn("font-medium", up ? "text-success" : down ? "text-danger" : "text-primary")}>{tag}</span>;
                  })()}{" "}
                  {SERVICE_TYPE_LABEL[c.serviceType]} {c.name} ·{" "}
                  {c.deltas.map((d, j) => (
                    <span key={d.label} className="tabular-nums">
                      {j > 0 && " · "}
                      {d.label} {d.from} → <span className="font-semibold text-primary">{d.to}</span> {d.unit}{" "}
                      <span className={cn("font-medium", d.to > d.from ? "text-success" : "text-danger")}>
                        ({d.to > d.from ? "เพิ่มขึ้น" : "ลดลง"} {Math.abs(d.to - d.from)} {d.unit})
                      </span>
                    </span>
                  ))}
                </li>
              ))}
            </ul>
          )}
          {s.monthly && (
            <p className="tabular-nums">
              ค่าบริการ {formatBaht(s.monthly.from)} → <span className="font-semibold text-primary">{formatBaht(s.monthly.to)}</span> บาท/เดือน{" "}
              <span className={cn("font-medium", D(s.monthly.to).gt(D(s.monthly.from)) ? "text-success" : "text-danger")}>
                ({D(s.monthly.to).gt(D(s.monthly.from)) ? "เพิ่มขึ้น" : "ลดลง"} {formatBaht(D(s.monthly.to).minus(D(s.monthly.from)).abs())} บาท)
              </span>
            </p>
          )}
          {!s.added.length && !s.removed.length && !s.changed.length && !s.monthly && <p className="text-ink-muted">ไม่มีการเปลี่ยนแปลงบริการและค่าบริการ</p>}
        </div>
      )}
    </div>
  );
}
