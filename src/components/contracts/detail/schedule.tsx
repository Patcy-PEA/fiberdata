import { ChevronDown, TriangleAlert } from "lucide-react";
import { formatBaht } from "@/lib/billing";
import type { ContractSchedule } from "@/lib/contracts/detail";
import { monthsLabel } from "@/lib/contracts/detail";
import { monthLabel, toBE } from "@/lib/dashboard/format";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { EmptyState, pill, Section } from "./bits";

/** ตารางค่าบริการรายเดือนจาก buildTimeline + monthlySchedule — จัดกลุ่มตามปี เปิดปีปัจจุบันไว้ */
export function Schedule({ s, thisMonth, recordedTotal }: { s: ContractSchedule; thisMonth: string; recordedTotal: string | null }) {
  const thisYear = Number(thisMonth.slice(0, 4));
  const openYear = s.years.some((y) => y.year === thisYear) ? thisYear : s.years[0]?.year;
  const mismatch = recordedTotal && s.months > 0 && !s.total.eq(recordedTotal);
  // ระบุครั้ง/ระยะเฉพาะเมื่อมีมากกว่า 1 ช่วงอัตรา — ถ้ามีช่วงเดียวจะซ้ำทุกแถวโดยไม่ช่วยอะไร
  const segKeys = new Set(s.years.flatMap((y) => y.rows.flatMap((r) => r.parts.map((p) => `${p.revisionNo}:${p.phaseNo}`))));
  const showSeg = segKeys.size > 1;

  return (
    <Section
      id="schedule-title"
      title="ตารางค่าบริการรายเดือน"
      subtitle="คำนวณจากทุกการแก้ไข (ครั้งใหม่มีผลแทนตั้งแต่ระยะแรก) · เดือนไม่เต็มคิดตามวันใช้งานจริง · ไม่รวม VAT"
    >
      {s.warnings.length > 0 && (
        <div role="note" className="flex gap-2.5 border-b border-divider bg-brand-gold/10 px-5 py-3 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
          <ul className="space-y-0.5">
            {s.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      {s.months === 0 ? (
        <EmptyState>ยังคำนวณตารางไม่ได้ — ต้องมีระยะที่ระบุวันเริ่มและวันสิ้นสุด</EmptyState>
      ) : (
        <>
          <div className="divide-y divide-divider">
            {s.years.map((y) => (
              <details key={y.year} open={y.year === openYear} className="group/year">
                <summary className="flex min-h-12 cursor-pointer list-none items-center gap-3 px-5 py-3 outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset [&::-webkit-details-marker]:hidden">
                  <ChevronDown className="size-4 shrink-0 -rotate-90 text-ink-muted transition-transform group-open/year:rotate-0" aria-hidden="true" />
                  <span className="font-semibold">ปี {toBE(y.year)}</span>
                  <span className="text-sm text-ink-muted">{y.rows.length} เดือน</span>
                  <span className="ml-auto text-sm whitespace-nowrap tabular-nums">
                    <span className="font-semibold text-primary">{formatBaht(y.total)}</span>
                    <span className="text-ink-muted"> บาท</span>
                  </span>
                </summary>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[560px] text-sm">
                    <thead className="bg-brand-purple-soft text-ink-muted">
                      <tr className="text-left">
                        <th scope="col" className="px-5 py-2 font-medium whitespace-nowrap">เดือน</th>
                        <th scope="col" className="px-3 py-2 font-medium whitespace-nowrap">ช่วงที่คิดค่าบริการ</th>
                        <th scope="col" className="px-5 py-2 text-right font-medium whitespace-nowrap">ค่าบริการ (บาท)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-divider">
                      {y.rows.map((r) => {
                        const now = r.month === thisMonth;
                        return (
                          <tr key={r.month} aria-current={now ? "date" : undefined} className={cn("align-top", now && "bg-brand-purple-tint/60")}>
                            <td className="px-5 py-2.5 whitespace-nowrap">
                              <span className={cn(now && "font-semibold text-primary")}>{monthLabel(r.month)}</span>
                              {now && <span className={cn(pill, "ml-2 bg-primary text-white")}>เดือนนี้</span>}
                            </td>
                            <td className="px-3 py-2.5">
                              <ul className="space-y-0.5">
                                {r.parts.map((p) => (
                                  <li key={p.from} className="text-ink-muted">
                                    {r.parts.length > 1 || p.days < p.daysInMonth ? (
                                      <span className="tabular-nums">
                                        {formatDmyBE(p.from)} – {formatDmyBE(p.to)} ({p.days}/{p.daysInMonth} วัน)
                                      </span>
                                    ) : (
                                      "เต็มเดือน"
                                    )}
                                    {showSeg && p.revisionNo != null && (
                                      <span>
                                        {" "}
                                        · {p.revisionNo === 0 ? "ต้นฉบับ" : `ครั้งที่ ${p.revisionNo}`} ระยะ {p.phaseNo}
                                      </span>
                                    )}
                                    {r.parts.length > 1 && <span className="tabular-nums"> · {formatBaht(p.amount)}</span>}
                                  </li>
                                ))}
                              </ul>
                              {r.partial && <span className={cn(pill, "mt-1 bg-brand-gold/15 text-primary")}>ไม่เต็มเดือน</span>}
                            </td>
                            <td className="px-5 py-2.5 text-right font-semibold whitespace-nowrap text-primary tabular-nums">{formatBaht(r.amount)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </details>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-divider bg-brand-purple-soft px-5 py-4">
            <span className="font-semibold">มูลค่าทั้งสัญญาตามตาราง</span>
            <span className="text-sm text-ink-muted">{monthsLabel(s.months)}</span>
            <span className="ml-auto text-lg whitespace-nowrap tabular-nums">
              <span className="font-semibold text-primary">{formatBaht(s.total)}</span>
              <span className="text-sm text-ink-muted"> บาท</span>
            </span>
          </div>
          {mismatch && (
            <p className="border-t border-divider px-5 py-3 text-sm text-ink-muted">
              มูลค่าตามเอกสารการแก้ไขครั้งล่าสุด <span className="tabular-nums">{formatBaht(recordedTotal)}</span> บาท — ต่างจากตาราง{" "}
              <span className="tabular-nums">{formatBaht(s.total.minus(recordedTotal))}</span> บาท (ตารางนับรวมทุกการแก้ไขตั้งแต่เริ่มสัญญา)
            </p>
          )}
        </>
      )}
    </Section>
  );
}
