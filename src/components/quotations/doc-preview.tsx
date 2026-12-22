import { Fragment } from "react";
import type { ServiceType } from "@/generated/prisma/enums";
import type { QuotationDoc } from "@/lib/quotations/document";
import { cn } from "@/lib/utils";

const ALIGN = {
  left: "text-left",
  center: "text-center",
  right: "text-right tabular-nums",
} as const;
/** สีพื้นอ่อนและขอบซ้ายตามประเภทบริการ (โทเคน svc เดียวกับหน้าสัญญา) */
const TINT: Record<ServiceType, string> = {
  DARK_FIBER: "border-pastel-yellow-bar bg-pastel-yellow/30",
  OPGW: "border-pastel-orange-bar bg-pastel-orange/30",
  SUBMARINE: "border-pastel-blue-bar bg-pastel-blue/30",
  WAVELENGTH: "border-pastel-teal-bar bg-pastel-teal/30",
  BANDWIDTH: "border-pastel-pink-bar bg-pastel-pink/30",
  SITE: "border-pastel-purple-bar bg-pastel-purple/30",
  CONDUIT: "border-pastel-green-bar bg-pastel-green/30",
};

/** หน่วยท้ายค่าในแต่ละช่อง (เฉพาะหน้าเว็บ — Word/PDF คงรูปตามไฟล์ตัวอย่าง): "(Core)" → Core, "(km)" → km, ค่าบริการ → บาท */
function unitOf(header: string, isAmount: boolean) {
  if (isAmount) return "บาท";
  const m = header.match(/\(([^)]+)\)/);
  if (m) return m[1];
  return header === "Mbps" || header === "วงจร" ? header : "";
}

/** คอลัมน์ชื่อเส้นทาง/สถานที่ (ต้นทาง ปลายทาง) = ช่อง 1 และ 2 (ช่อง 2 เฉพาะตารางเส้นทาง) */
const isName = (
  s: QuotationDoc["phases"][number]["sections"][number],
  ci: number,
) => ci === 1 || (ci === 2 && s.headers[2] === "ปลายทาง");

/** สรุปการใช้บริการบนหน้าเว็บ — โครงเดียวกับเอกสาร Word/PDF (ใช้โมเดลเอกสารเดียวกัน) */
export function DocPreview({ doc }: { doc: QuotationDoc }) {
  return (
    <div className="flex flex-col gap-6">
      {doc.phases.map((p, pi) => (
        <Fragment key={pi}>
          {pi > 0 && (
            <div
              role="separator"
              aria-hidden="true"
              className="flex items-center gap-3 px-2"
            >
              <span className="h-px flex-1 border-t border-dashed border-ink-subtle/60" />
              <span className="size-1.5 rotate-45 bg-brand-gold" />
              <span className="h-px flex-1 border-t border-dashed border-ink-subtle/60" />
            </div>
          )}
          <section
            aria-label={p.heading?.label ?? "รายการค่าบริการ"}
            className="rounded-card border border-border bg-card px-4 py-3.5 shadow-card sm:px-5"
          >
            {p.heading && (
              <h2 className="mb-0.5 text-base font-semibold text-primary">
                {p.heading.label}
                <span className="font-normal text-ink">{p.heading.rest}</span>
              </h2>
            )}
            {p.totalText && (
              <p className="mb-3 text-sm text-ink-muted">{p.totalText}</p>
            )}
            <div className="flex flex-col gap-4">
              {p.sections.map((s) => {
                const units = s.headers.map((h, i) =>
                  unitOf(h, i === s.headers.length - 1),
                );
                return (
                  <div
                    key={s.title}
                    className={cn(
                      "rounded-control border-l-4 p-3",
                      TINT[s.serviceType],
                    )}
                  >
                    <h3 className="text-sm font-semibold">{s.title}</h3>
                    <p className="mb-1.5 text-xs text-ink-muted">{s.rateText}</p>
                    <div className="overflow-x-auto overflow-y-hidden rounded-lg border border-ink-subtle/35">
                      <table className="-m-px w-[calc(100%+1px)] min-w-[640px] border-collapse text-sm">
                        <thead>
                          <tr className="bg-[color-mix(in_oklch,var(--color-ink),white_96%)]">
                            {s.headers.map((h) => (
                              <th
                                key={h}
                                scope="col"
                                className="border border-ink-subtle/35 px-2 py-1 text-center text-xs font-semibold whitespace-pre-line text-ink"
                              >
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {s.rows.map((r, ri) => (
                            <tr key={ri}>
                              {r.cells.map((c, ci) => (
                                <td
                                  key={ci}
                                  className={cn(
                                    "border border-ink-subtle/35 px-2 py-1.5 align-top",
                                    ALIGN[s.aligns[ci]],
                                    ci === 0 && "font-semibold",
                                    isName(s, ci) &&
                                      "font-semibold text-primary",
                                  )}
                                >
                                  {c}
                                  {c && units[ci] && (
                                    <span className="ml-1 text-xs font-normal text-ink-muted">
                                      {units[ci]}
                                    </span>
                                  )}
                                </td>
                              ))}
                            </tr>
                          ))}
                          {s.minRow && (
                            <tr>
                              <td className="border border-ink-subtle/35 px-2.5 py-2 text-center font-semibold">
                                {s.minRow.no}
                              </td>
                              <td
                                colSpan={s.headers.length - 2}
                                className="border border-ink-subtle/35 px-2.5 py-2 font-semibold text-primary"
                              >
                                {s.minRow.text}
                              </td>
                              <td className="border border-ink-subtle/35 px-2.5 py-2 text-right tabular-nums">
                                {s.minRow.amount}
                              </td>
                            </tr>
                          )}
                          <tr className="font-semibold">
                            <td
                              colSpan={s.headers.length - 1}
                              className="border border-ink-subtle/35 px-2.5 py-2 text-center"
                            >
                              {s.totalLabel}
                            </td>
                            <td className="border border-ink-subtle/35 px-2.5 py-2 text-right tabular-nums">
                              {s.total}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div
                      className={cn(
                        "mt-1.5 text-sm text-ink-muted",
                        !s.notes.length && "hidden",
                      )}
                    >
                      <span className="underline">หมายเหตุ</span>:{" "}
                      {s.notes.length === 1 ? (
                        s.notes[0]
                      ) : (
                        <ol className="ml-6 list-decimal">
                          {s.notes.map((n, ni) => (
                            <li key={ni}>{n}</li>
                          ))}
                        </ol>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-4 flex flex-wrap items-baseline justify-end gap-x-3 border-t border-divider pt-3">
              <span className="font-semibold">{p.heading ? `รวมค่าบริการ${p.heading.label}` : "รวมค่าบริการ"}</span>
              <span className="text-lg font-bold text-primary tabular-nums">{p.monthlyTotal}</span>
              <span className="text-sm text-ink-muted">บาท/เดือน (ไม่รวมภาษีมูลค่าเพิ่ม)</span>
            </p>
          </section>
        </Fragment>
      ))}
      {doc.note && (
        <p className="text-sm text-ink-muted">
          <span className="underline">หมายเหตุ</span>: {doc.note}
        </p>
      )}
    </div>
  );
}
