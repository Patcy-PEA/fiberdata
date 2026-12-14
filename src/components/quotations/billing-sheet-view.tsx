"use client";

import { AlertTriangle, ChevronDown, FileDown, Info } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { buttonVariants, Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatBaht } from "@/lib/billing";
import { buildBillingSheet, fmtSheetDate, fmtSheetMonth } from "@/lib/quotations/billing-sheet";
import type { SheetPageData } from "@/lib/quotations/load-sheet";
import { cn } from "@/lib/utils";
import { saveBillingMonths } from "@/app/(app)/quotations/actions";

const monthInput =
  "h-11 w-full rounded-lg border border-border bg-card px-3 text-base tabular-nums outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/30 disabled:bg-surface disabled:text-ink-muted";

const EXPORTS = [
  { value: "pdf", label: "PDF (.pdf)" },
  { value: "xlsx", label: "Excel (.xlsx)" },
] as const;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="text-right tabular-nums">{children}</dd>
    </div>
  );
}

export function BillingSheetView({ data }: { data: SheetPageData }) {
  const { input, quotationId, canEdit } = data;
  const isAmend = input.revisionType !== "ORIGINAL";
  const [billingStart, setBillingStart] = useState(input.billingStart ?? "");
  const [paidThrough, setPaidThrough] = useState(input.paidThrough ?? "");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const dirty = billingStart !== (input.billingStart ?? "") || (isAmend && paidThrough !== (input.paidThrough ?? ""));
  const sheet = useMemo(
    () => buildBillingSheet({ ...input, billingStart: billingStart || null, paidThrough: paidThrough || null }),
    [input, billingStart, paidThrough],
  );
  const exportable = sheet.ok && !!input.billingStart && !dirty;

  function save() {
    setMessage(null);
    startTransition(async () => {
      const r = await saveBillingMonths(quotationId, { billingStart: billingStart || null, paidThrough: isAmend ? paidThrough || null : null });
      if (r.message) setMessage(r.message);
    });
  }

  return (
    <div className="space-y-4">
      <section aria-labelledby="calc-inputs" className="rounded-card border border-border bg-card px-5 py-4 shadow-card sm:px-6">
        <h2 id="calc-inputs" className="text-lg font-semibold">
          เดือนที่คาดว่าจะเริ่มเรียกเก็บ
        </h2>
        <p className="mt-1 flex gap-2 text-sm text-ink-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          เป็นประมาณการ — เก็บค่าบริการได้จริงเมื่อบริษัทส่งหนังสือยืนยันการใช้บริการมา เปลี่ยนเดือนแล้วตารางคำนวณใหม่ทันที
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            เดือนที่คาดว่าจะเริ่มเรียกเก็บ
            <input type="month" className={cn(monthInput, "mt-1")} value={billingStart} disabled={!canEdit} onChange={(e) => setBillingStart(e.target.value)} />
          </label>
          {isAmend && (
            <label className="block text-sm font-medium">
              ชำระค่าบริการเดิมไว้ถึงเดือน
              <input
                type="month"
                className={cn(monthInput, "mt-1")}
                value={paidThrough}
                placeholder={billingStart}
                disabled={!canEdit}
                onChange={(e) => setPaidThrough(e.target.value)}
              />
              <span className="mt-1 block text-xs font-normal text-ink-muted">เว้นว่าง = เดือนก่อนเดือนเริ่มเรียกเก็บ</span>
            </label>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {canEdit && (
            <Button type="button" size="lg" onClick={save} disabled={pending || !dirty}>
              {pending ? "กำลังบันทึก…" : "บันทึก"}
            </Button>
          )}
          {exportable ? (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger className={buttonVariants({ variant: "outline", size: "lg" })}>
                <FileDown aria-hidden="true" /> ส่งออก <ChevronDown className="size-4" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-[200px] rounded-xl p-1.5 shadow-menu ring-border">
                {EXPORTS.map((f) => (
                  <DropdownMenuItem key={f.value} render={<a href={`/api/quotations/${quotationId}/calc?format=${f.value}`} />} className="rounded-lg px-3 py-2.5 text-sm">
                    {f.label}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="text-sm text-ink-muted">
              {!billingStart ? "เลือกเดือนก่อน ตารางจะคำนวณให้ทันที" : !sheet.ok ? "ส่งออกไม่ได้จนกว่าจะแก้ข้อมูลตามข้อความด้านล่าง" : dirty ? "บันทึกเดือนก่อน จึงจะส่งออกได้" : "เลือกเดือนแล้วกดบันทึกเพื่อส่งออก"}
            </span>
          )}
          {!canEdit && <span className="text-sm text-ink-muted">สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — บันทึกเดือนได้เฉพาะ กบท.</span>}
        </div>
        {message && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {message}
          </p>
        )}
      </section>

      {!sheet.ok && !billingStart ? (
        <p className="px-2 text-ink-muted">เลือกเดือนที่คาดว่าจะเริ่มเรียกเก็บด้านบน แล้วระบบจะแสดงสรุปและตารางรายเดือน</p>
      ) : !sheet.ok ? (
        <section role="alert" className="flex gap-3 rounded-card border border-secondary/60 bg-pastel-yellow px-5 py-4 text-pastel-yellow-ink">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">{sheet.reason}</p>
            <Link href={`/quotations/${quotationId}/edit`} className="mt-1 inline-block text-sm underline underline-offset-2">
              ไปแก้ไขใบเสนอ
            </Link>
          </div>
        </section>
      ) : (
        <>
          {sheet.warnings.length > 0 && (
            <ul className="rounded-card border border-secondary/60 bg-pastel-yellow px-5 py-3 text-sm text-pastel-yellow-ink">
              {sheet.warnings.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          <section aria-labelledby="calc-summary" className="rounded-card border border-border bg-card px-5 py-4 shadow-card sm:px-6">
            <h2 id="calc-summary" className="text-lg font-semibold">
              สรุป
            </h2>
            <dl className="mt-1 divide-y divide-divider">
              <Row label="ระยะเวลา">
                {fmtSheetDate(sheet.summary.start)} – {fmtSheetDate(sheet.summary.end)} ({sheet.summary.durationText})
              </Row>
              <Row label="ค่าบริการต่อเดือน (ไม่รวม VAT)">
                <span className="font-semibold text-primary">{formatBaht(sheet.summary.monthlyTotal)}</span> บาท
                <span className="block text-sm text-ink-muted">
                  {sheet.columns.map((c) => `${c.label} ${sheet.summary.percent[c.key]}%`).join(" · ")}
                </span>
              </Row>
              <Row label="ค่าบริการทั้งสัญญา">
                <span className="font-semibold">{formatBaht(sheet.summary.contractTotal)}</span> บาท
              </Row>
              <Row label="หลักประกัน e-LG (10%)">
                <span className="font-semibold">{formatBaht(sheet.summary.guarantee)}</span> บาท
                <span className="block text-sm text-ink-muted">คิดจากค่าบริการของเอกสารฉบับนี้เท่านั้น</span>
              </Row>
              <Row label={`ที่ต้องชำระในเดือน ${fmtSheetMonth(sheet.summary.firstDueMonth!)}`}>
                <span className="text-base font-semibold text-primary">{formatBaht(sheet.summary.firstDue ?? 0)}</span> บาท
                {sheet.rows.find((r) => r.month === sheet.summary.firstDueMonth)?.note === "EXEMPT" && (
                  <span className="block text-sm text-ink-muted">ยกเว้น — ยอดที่ชำระไว้เกินยกไปหักลบเดือนถัดไป</span>
                )}
              </Row>
              {sheet.summary.nextMonth && (
                <Row label={`ตั้งแต่เดือน ${fmtSheetMonth(sheet.summary.nextMonth)}`}>
                  เดือนละ <span className="font-semibold">{formatBaht(sheet.summary.normalMonthly)}</span> บาท
                </Row>
              )}
            </dl>
          </section>

          <section aria-labelledby="calc-table" className="rounded-card border border-border bg-card px-3 py-4 shadow-card sm:px-4">
            <h2 id="calc-table" className="px-2 text-lg font-semibold sm:px-2">
              ตารางรายเดือน
            </h2>
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-divider text-left text-ink-muted">
                    <th scope="col" className="px-2 py-2 font-medium">วันเริ่มต้น</th>
                    <th scope="col" className="px-2 py-2 font-medium">วันสิ้นสุด</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">จำนวนวัน</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">วันในเดือน</th>
                    {sheet.columns.map((c) => (
                      <th key={c.key} scope="col" className="px-2 py-2 text-right font-medium">
                        {c.label}
                      </th>
                    ))}
                    {isAmend && (
                      <th scope="col" className="px-2 py-2 text-right font-medium">
                        ชำระไว้
                      </th>
                    )}
                    <th scope="col" className="px-2 py-2 text-right font-medium">
                      ที่ต้องชำระ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sheet.rows.map((r) => (
                    <tr key={r.month} className={cn("border-b border-divider last:border-0", r.month === sheet.summary.firstDueMonth && "bg-brand-purple-soft font-semibold")}>
                      <td className="px-2 py-1.5">{fmtSheetDate(r.from)}</td>
                      <td className="px-2 py-1.5">{fmtSheetDate(r.to)}</td>
                      <td className="px-2 py-1.5 text-right">{r.days}</td>
                      <td className="px-2 py-1.5 text-right">{r.daysInMonth}</td>
                      {sheet.columns.map((c) => (
                        <td key={c.key} className="px-2 py-1.5 text-right">
                          {formatBaht(r.amounts[c.key])}
                        </td>
                      ))}
                      {isAmend && <td className="px-2 py-1.5 text-right">{r.paid ? formatBaht(r.paid) : ""}</td>}
                      <td className="px-2 py-1.5 text-right">
                        {r.due === null ? "" : r.note ? <span className="text-ink-muted">ยกเว้น{r.note === "OFFSET" ? " (หักลบ)" : ""}</span> : formatBaht(r.due)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
