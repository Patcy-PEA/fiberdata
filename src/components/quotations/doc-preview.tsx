import type { QuotationDoc } from "@/lib/quotations/document";
import { cn } from "@/lib/utils";

const ALIGN = { left: "text-left", center: "text-center", right: "text-right tabular-nums" } as const;

/** สรุปการใช้บริการบนหน้าเว็บ — โครงเดียวกับเอกสาร Word/PDF (ใช้โมเดลเอกสารเดียวกัน) */
export function DocPreview({ doc }: { doc: QuotationDoc }) {
  return (
    <div className="flex flex-col gap-6">
      {doc.phases.map((p, pi) => (
        <section key={pi} aria-label={p.heading?.label ?? "รายการค่าบริการ"} className="rounded-card border border-border bg-card px-5 py-5 shadow-card sm:px-6">
          {p.heading && (
            <h2 className="mb-1 text-lg font-semibold text-primary">
              {p.heading.label}
              <span className="font-normal text-ink">{p.heading.rest}</span>
            </h2>
          )}
          {p.totalText && <p className="mb-4 text-ink-muted">{p.totalText}</p>}
          <div className="flex flex-col gap-6">
            {p.sections.map((s) => (
              <div key={s.title}>
                <h3 className="font-semibold">{s.title}</h3>
                <p className="mb-2 text-sm text-ink-muted">{s.rateText}</p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-sm">
                    <thead>
                      <tr className="bg-brand-purple-soft">
                        {s.headers.map((h) => (
                          <th key={h} scope="col" className="border border-divider px-2.5 py-2 text-center font-medium whitespace-pre-line">
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {s.rows.map((r, ri) => (
                        <tr key={ri}>
                          {r.cells.map((c, ci) => (
                            <td key={ci} className={cn("border border-divider px-2.5 py-2 align-top", ALIGN[s.aligns[ci]])}>
                              {c}
                            </td>
                          ))}
                        </tr>
                      ))}
                      {s.minRow && (
                        <tr>
                          <td className="border border-divider px-2.5 py-2 text-center">{s.minRow.no}</td>
                          <td colSpan={s.headers.length - 2} className="border border-divider px-2.5 py-2">
                            {s.minRow.text}
                          </td>
                          <td className="border border-divider px-2.5 py-2 text-right tabular-nums">{s.minRow.amount}</td>
                        </tr>
                      )}
                      <tr className="font-semibold">
                        <td colSpan={s.headers.length - 1} className="border border-divider px-2.5 py-2 text-center">
                          {s.totalLabel}
                        </td>
                        <td className="border border-divider px-2.5 py-2 text-right tabular-nums">{s.total}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="mt-1.5 text-sm text-ink-muted">
                  <span className="underline">หมายเหตุ</span>:{" "}
                  {s.notes.length === 1 ? (
                    s.notes[0]
                  ) : (
                    <ol className="ml-6 list-decimal">
                      {s.notes.map((n) => (
                        <li key={n}>{n}</li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      {doc.note && (
        <p className="text-sm text-ink-muted">
          <span className="underline">หมายเหตุ</span>: {doc.note}
        </p>
      )}
    </div>
  );
}
