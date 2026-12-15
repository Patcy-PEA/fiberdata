"use client";

import { AlertTriangle, CalendarDays, ChevronDown, FileDown, Info } from "lucide-react";
import Link from "next/link";
import { Fragment, useMemo, useState, useTransition } from "react";
import { buttonVariants, Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { buildTimeline, D, formatBaht, lastDayOf, nextMonth, yearMonthOf } from "@/lib/billing";
import { buildBillingSheet, clipSegments, fmtSheetDate, fmtSheetMonth, prevMonth, resolveBillingStart } from "@/lib/quotations/billing-sheet";
import { serviceRateText } from "@/lib/quotations/document";
import type { SheetPageData } from "@/lib/quotations/load-sheet";
import { cn } from "@/lib/utils";
import { SERVICE_DOT } from "@/components/contracts/badges";
import { DatePicker } from "./date-picker";
import { MonthPicker } from "./month-picker";
import { saveBillingMonths } from "@/app/(app)/quotations/actions";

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
  const docStart = input.phases.reduce<string | null>((m, p) => (p.start && (!m || p.start < m) ? p.start : m), null);
  const docEnd = input.phases.reduce<string | null>((m, p) => ((p.end ?? input.fallbackEnd) && (!m || (p.end ?? input.fallbackEnd)! > m) ? (p.end ?? input.fallbackEnd) : m), null);
  // ระยะของใบเสนอเรียงตามวันเริ่ม (วันสิ้นสุดที่ว่าง = ใช้วันสิ้นสุดรวมของเอกสาร)
  const phaseRanges = input.phases
    .filter((p) => p.start && (p.end ?? input.fallbackEnd))
    .map((p) => ({ start: p.start!, end: (p.end ?? input.fallbackEnd)! }))
    .sort((a, b) => a.start.localeCompare(b.start));
  // เดือนเริ่มเรียกเก็บ: ค่าอัตโนมัติ = เดือนถัดจากวันสิ้นสุดค่าบริการเดิม; เก็บใน state เฉพาะที่ผู้ใช้เลือกเอง ("" = อัตโนมัติ)
  const autoMonthOf = (pt: string | null) => (isAmend && pt ? nextMonth(yearMonthOf(pt)) : "");
  const [billingStart, setBillingStart] = useState(isAmend && input.billingStart === autoMonthOf(input.paidTo) ? "" : (input.billingStart ?? ""));
  const paidFrom = docStart ?? ""; // บังคับนับจากวันแรกของใบเสนอ
  const [paidTo, setPaidTo] = useState(input.paidTo ?? "");
  const [paidMonthly, setPaidMonthly] = useState(input.paidMonthly ?? ""); // แก้ค่าบริการเดิม/เดือนเอง ("" = ใช้ค่าจากสัญญา)
  const [editingFee, setEditingFee] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const paidFromValue = null as string | null; // บังคับ = วันเริ่มเอกสาร ไม่ต้องเก็บ
  const effective = resolveBillingStart({ revisionType: input.revisionType, billingStart: billingStart || null, paidTo: paidTo || null }) ?? "";
  const paidMonthlyValue = /^\d{1,12}(\.\d{1,2})?$/.test(paidMonthly) && Number(paidMonthly) > 0 ? paidMonthly : null;
  const dirty =
    effective !== (input.billingStart ?? "") ||
    (isAmend && (paidFromValue !== input.paidFrom || (paidTo || null) !== input.paidTo || paidMonthlyValue !== (input.paidMonthly ?? null)));
  const sheet = useMemo(
    () => buildBillingSheet({ ...input, billingStart: billingStart || null, paidFrom: paidFromValue, paidTo: paidTo || null, paidMonthly: paidMonthlyValue }),
    [input, billingStart, paidFromValue, paidTo, paidMonthlyValue],
  );
  const exportable = sheet.ok && !!input.billingStart && !dirty;
  const multiPhase = sheet.ok && sheet.phases.length > 1;
  const phaseIdxOf = (from: string) => (sheet.ok ? Math.max(0, sheet.phases.findIndex((ph) => from >= ph.start && from <= ph.end)) : 0);
  const tableCols = sheet.ok ? 4 + sheet.columns.length + (isAmend ? 1 : 0) + 2 : 0;

  // ค่าบริการเดิมที่นับว่าชำระ = เส้นเวลาของสัญญาเดิมตัดตามช่วงวันที่ที่เลือก
  const oldFee = useMemo(() => {
    if (!isAmend || (!input.baseRevisions?.length && !paidMonthlyValue) || !paidFrom) return [];
    const end = paidTo || (effective ? lastDayOf(prevMonth(effective)) : docEnd);
    if (paidMonthlyValue) return end && end >= paidFrom ? [{ start: paidFrom, end, monthly: D(paidMonthlyValue) }] : [];
    try {
      return clipSegments(buildTimeline(input.baseRevisions!).segments, paidFrom, end);
    } catch {
      return [];
    }
  }, [isAmend, input.baseRevisions, paidFrom, paidTo, effective, docEnd, paidMonthlyValue]);

  function save() {
    setMessage(null);
    startTransition(async () => {
      const r = await saveBillingMonths(quotationId, {
        billingStart: effective || null,
        paidFrom: isAmend ? paidFromValue : null,
        paidTo: isAmend ? paidTo || null : null,
        paidMonthly: isAmend ? paidMonthlyValue : null,
      });
      if (r.message) setMessage(r.message);
    });
  }

  return (
    <div className="space-y-4">
      <section aria-labelledby="calc-inputs" className="rounded-card border border-border bg-card px-5 py-4 shadow-card sm:px-6">
        <h2 id="calc-inputs" className="text-lg font-semibold">
          {isAmend ? "ค่าบริการเดิมที่ชำระไว้" : "เดือนที่คาดว่าจะเริ่มเรียกเก็บ"}
        </h2>
        <p className="mt-1 flex gap-2 text-sm text-ink-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          สามารถปรับเปลี่ยนกำหนดการชำระเงินใหม่ได้
        </p>
        {isAmend ? (
          <>
            <div className="mt-4 rounded-lg border border-divider bg-surface px-4 py-3 text-sm">
              <div className="flex items-center justify-between gap-3">
                <p className="font-medium">
                  ค่าบริการเดิม ({paidMonthlyValue ? "แก้ไขเอง" : `จากสัญญา ${data.contractNo ?? "เดิม"}`}, ไม่รวม VAT)
                </p>
                {canEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (!editingFee && !paidMonthly && oldFee.length === 1) setPaidMonthly(D(oldFee[0].monthly).toFixed(2));
                      setEditingFee((v) => !v);
                    }}
                  >
                    {editingFee ? "เสร็จ" : "แก้ไข"}
                  </Button>
                )}
              </div>
              {editingFee && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label htmlFor="calc-old-fee" className="text-ink-muted">
                    ค่าบริการเดิม/เดือน
                  </label>
                  <input
                    id="calc-old-fee"
                    inputMode="decimal"
                    value={paidMonthly}
                    onChange={(e) => setPaidMonthly(e.target.value.replace(/,/g, "").trim())}
                    placeholder="เช่น 32345.00"
                    aria-invalid={paidMonthly !== "" && !paidMonthlyValue}
                    className="h-9 w-40 rounded-lg border border-border bg-card px-3 text-right text-sm tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive"
                  />
                  <span className="text-ink-muted">บาท (ใช้กับทั้งช่วงที่เลือก)</span>
                  {paidMonthly && (
                    <button type="button" onClick={() => setPaidMonthly("")} className="text-sm underline underline-offset-2">
                      ใช้ค่าตามสัญญา
                    </button>
                  )}
                  {paidMonthly !== "" && !paidMonthlyValue && <span className="w-full text-sm text-destructive">กรอกตัวเลขมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)</span>}
                </div>
              )}
              {oldFee.length ? (
                <ul className="mt-1.5 divide-y divide-divider">
                  {oldFee.map((s) => (
                    <li key={s.start} className="flex items-baseline justify-between gap-3 py-1.5 tabular-nums">
                      <span className="text-ink-muted">
                        {fmtSheetDate(s.start)} – {fmtSheetDate(s.end)}
                      </span>
                      <span>
                        <span className="font-semibold">{formatBaht(s.monthly)}</span> บาท/เดือน
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-ink-muted">{input.baseRevisions?.length ? "เลือกวันที่ด้านล่าง แล้วจะแสดงค่าบริการเดิมในช่วงนั้น" : "ไม่พบค่าบริการเดิมของสัญญานี้ในระบบ — ยอดชำระไว้ถือเป็น 0"}</p>
              )}
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <span id="calc-from-label" className="mb-1.5 block text-sm font-medium">
                  เริ่มนับตั้งแต่วันที่
                </span>
                <div aria-labelledby="calc-from-label" className="flex h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-base tabular-nums text-ink-muted">
                  <CalendarDays className="size-4" aria-hidden="true" />
                  {docStart ? fmtSheetDate(docStart) : "—"}
                </div>
              </div>
              <div>
                <span id="calc-to-label" className="mb-1.5 block text-sm font-medium">
                  ถึงวันที่
                </span>
                <DatePicker
                  value={paidTo}
                  onChange={setPaidTo}
                  labelledBy="calc-to-label"
                  disabled={!canEdit}
                  placeholder="เลือกวันสิ้นสุด"
                  min={paidFrom || undefined}
                  max={docEnd || undefined}
                  startMonth={paidFrom ? yearMonthOf(paidFrom) : undefined}
                />
              </div>
            </div>
            {docStart && docEnd && (
              <p className="mt-2 text-xs text-ink-muted">
                นับตั้งแต่วันแรกของใบเสนอราคา (กำหนดตามใบเสนอ แก้ไม่ได้) ถึงวันที่ไม่เกินวันสิ้นสุดของระยะสุดท้าย
              </p>
            )}
            {canEdit && phaseRanges.length > 1 && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                <span className="text-ink-muted">เลือกวันสิ้นสุดตามระยะในใบเสนอ:</span>
                {phaseRanges.map((r, i) => {
                  const active = paidTo === r.end;
                  return (
                    <button
                      key={r.start}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setPaidTo(r.end);
                      }}
                      className={cn("rounded-full border px-3 py-1 tabular-nums transition-colors", active ? "border-secondary bg-pastel-yellow text-primary" : "border-border bg-card hover:bg-surface")}
                    >
                      นับถึงสิ้นระยะที่ {i + 1} · {fmtSheetDate(r.end)}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div>
                <span id="calc-start-label" className="mb-1.5 block text-sm font-medium">
                  เดือนที่เริ่มเรียกเก็บ
                </span>
                <MonthPicker value={effective} onChange={setBillingStart} labelledBy="calc-start-label" disabled={!canEdit} defaultYear={Number(docStart?.slice(0, 4)) || undefined} />
                <p className="mt-1.5 text-xs text-ink-muted">
                  {billingStart && billingStart !== autoMonthOf(paidTo || null) ? (
                    <>
                      เลือกเอง ·{" "}
                      <button type="button" className="underline underline-offset-2" onClick={() => setBillingStart("")}>
                        ใช้เดือนถัดจากวันสิ้นสุดอัตโนมัติ{paidTo ? ` (${fmtSheetMonth(autoMonthOf(paidTo))})` : ""}
                      </button>
                    </>
                  ) : (
                    "ค่าเริ่มต้นเป็นเดือนถัดจากวันสิ้นสุดค่าบริการเดิม — เลือกเดือน/ปีใหม่ได้"
                  )}
                </p>
              </div>
            </div>
          </>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <span id="calc-start-label" className="mb-1.5 block text-sm font-medium">
                เดือนที่คาดว่าจะเริ่มเรียกเก็บ
              </span>
              <MonthPicker value={billingStart} onChange={setBillingStart} labelledBy="calc-start-label" disabled={!canEdit} defaultYear={Number(docStart?.slice(0, 4)) || undefined} />
            </div>
          </div>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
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
              {!effective ? (isAmend ? "เลือกวันสิ้นสุดของค่าบริการเดิม" : "เลือกเดือน/ปี ที่บริษัทเริ่มชำระค่าบริการ") : !sheet.ok ? "ส่งออกไม่ได้จนกว่าจะแก้ข้อมูลตามข้อความด้านล่าง" : dirty ? "กรอกรายละเอียดให้ครบก่อนบันทึก" : "เลือกเดือนแล้วกดบันทึกเพื่อส่งออก"}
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

      {!sheet.ok && !effective ? (
        <p className="px-2 text-ink-muted">กรอกรายละเอียดเพื่อจัดทำตารางคำนวณค่าบริการ</p>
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
                  {sheet.summary.percentText}
                </span>
              </Row>
              <Row label="ค่าบริการทั้งสัญญา">
                <span className="font-semibold">{formatBaht(sheet.summary.contractTotal)}</span> บาท
              </Row>
              <Row label="หลักประกัน e-LG (10%)">
                <span className="font-semibold">{formatBaht(sheet.summary.guarantee)}</span> บาท
              </Row>
            </dl>
            <div className="mt-3 rounded-card border border-secondary/60 bg-pastel-yellow px-5 py-4 text-primary">
              {sheet.summary.arrearsFrom && sheet.summary.arrearsTo && (
                <div className="mt-3 rounded-lg bg-card/70 px-4 py-3 text-sm tabular-nums">
                  <p className="text-xs text-ink-muted">สรุปการชำระค่าบริการ</p>
                  <div className="mt-1 flex items-baseline justify-between gap-3">
                    <span>
                      {isAmend ? "ส่วนต่างย้อนหลัง" : "ค่าบริการย้อนหลัง"} {fmtSheetMonth(sheet.summary.arrearsFrom)} – {fmtSheetMonth(sheet.summary.arrearsTo)}
                      {isAmend && <span className="block text-xs text-ink-muted">ค่าใหม่ − ค่าเดิมที่ชำระไว้ ของแต่ละเดือน</span>}
                    </span>
                    <span>
                      <span className="font-semibold">{formatBaht(sheet.summary.arrears)}</span> บาท
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-3 border-t border-divider pt-1.5">
                    <span>
                      ค่าบริการเดือน {fmtSheetMonth(sheet.summary.firstDueMonth!)}
                    </span>
                    <span>
                      <span className="font-semibold">{formatBaht(sheet.summary.firstMonthCharge)}</span> บาท
                    </span>
                  </div>
                </div>
              )}
              <p className="mt-3 text-xs text-ink-muted">แบ่งยอดนี้ตามสัดส่วนค่าบริการแต่ละประเภทของใบเสนอ</p>
              <ul className="mt-1.5 grid gap-2 sm:grid-cols-3">
                {sheet.summary.firstDueByService.map((s) => (
                  <li key={s.key} className="rounded-lg border border-secondary/40 bg-card/70 px-3 py-2 tabular-nums">
                    <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", SERVICE_DOT[s.key as keyof typeof SERVICE_DOT] ?? "bg-divider")} />
                      {s.label} · {s.percent}%
                    </p>
                    <p className="mt-0.5 text-sm">
                      <span className="font-semibold text-primary">{formatBaht(s.amount)}</span> บาท
                    </p>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-secondary/40 pt-3">
                <h3 className="text-base font-semibold">ที่ต้องชำระในเดือน {fmtSheetMonth(sheet.summary.firstDueMonth!)}</h3>
                <p className="tabular-nums">
                  <span className="text-2xl font-bold text-primary">{formatBaht(sheet.summary.firstDue ?? 0)}</span> บาท
                </p>
              </div>
              {sheet.rows.find((r) => r.month === sheet.summary.firstDueMonth)?.note === "EXEMPT" && (
                <p className="mt-1 text-sm">ยกเว้น — ยอดที่ชำระไว้เกินยกไปหักลบเดือนถัดไป</p>
              )}
              {sheet.summary.nextMonth && (
                <p className="mt-3 border-t border-secondary/40 pt-3 text-sm">
                  และตั้งแต่เดือน {fmtSheetMonth(sheet.summary.nextMonth)} เป็นต้นไป จะเรียกเก็บค่าบริการตามยอดปกติ เป็นเงิน{" "}
                  <span className="font-semibold tabular-nums">{formatBaht(sheet.summary.normalMonthly)}</span> บาทต่อเดือน (ไม่รวมภาษีมูลค่าเพิ่ม)
                </p>
              )}
              {sheet.summary.nextMonth && (
                <ol className="mt-2 divide-y divide-secondary/40 rounded-lg bg-card/70 px-3" aria-label="ค่าบริการอัตราปกติรายเดือนแยกประเภท">
                  {sheet.summary.normalByService.map((s, i) => (
                    <li key={s.key} className="flex items-center gap-2 py-2 text-sm tabular-nums">
                      <span className="w-5 text-ink-muted">{i + 1}.</span>
                      <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", SERVICE_DOT[s.key as keyof typeof SERVICE_DOT] ?? "bg-divider")} />
                      <span className="flex-1">{s.label}</span>
                      <span>
                        <span className="font-semibold text-primary">{formatBaht(s.amount)}</span> บาท/เดือน
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </section>

          {sheet.phases.length > 1 && (
            <section aria-labelledby="calc-phases" className="rounded-card border border-border bg-card px-5 py-4 shadow-card sm:px-6">
              <h2 id="calc-phases" className="text-lg font-semibold">
                รายละเอียดอัตราค่าบริการรายเดือน
              </h2>
              <div className="mt-3 space-y-3">
                {sheet.phases.map((p, i) => (
                  <div key={p.start} className="overflow-hidden rounded-lg border border-divider">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 bg-surface px-4 py-2.5">
                      <h3 className="font-semibold">
                        ระยะที่ {i + 1}{" "}
                        <span className="font-normal text-ink-muted">
                          ตั้งแต่ {fmtSheetDate(p.start)} ถึง {fmtSheetDate(p.end)}
                        </span>
                      </h3>
                      <p className="tabular-nums">
                        <span className="font-semibold text-primary">{formatBaht(p.monthlyTotal)}</span> บาท/เดือน
                      </p>
                    </div>
                    <ul className="divide-y divide-divider px-4 text-sm">
                      {p.byService.filter((x) => x.key !== "ADJUST" || Number(x.amount) !== 0).map((x) => (
                        <li key={x.key} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2">
                          <span className="flex min-w-32 items-center gap-1.5 font-medium">
                            <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", SERVICE_DOT[x.key as keyof typeof SERVICE_DOT] ?? "bg-divider")} />
                            {x.label}
                          </span>
                          <span className="flex-1 text-ink-muted">{serviceRateText(x.key, x.rates)}</span>
                          <span className="tabular-nums">
                            <span className="font-semibold">{formatBaht(x.amount)}</span> บาท/เดือน
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="calc-table" className="rounded-card border border-border bg-card px-3 py-4 shadow-card sm:px-4">
            <h2 id="calc-table" className="px-2 text-lg font-semibold sm:px-2">
              ตารางรายเดือน
            </h2>
            {sheet.summary.arrearsFrom && (
              <p className="mt-1 px-2 text-sm text-ink-muted">
                {isAmend ? "ส่วนต่างของแต่ละเดือนก่อนหน้า" : "ค่าบริการของแต่ละเดือนก่อนหน้า"} ทบรวมชำระในเดือน {fmtSheetMonth(sheet.summary.firstDueMonth!)}
              </p>
            )}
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
                      {isAmend ? "ส่วนต่าง" : "ทบเข้ายอดเดือนเริ่มเก็บ"}
                    </th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">
                      ที่ต้องชำระ
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sheet.rows.map((r, ri) => {
                    const pIdx = multiPhase ? phaseIdxOf(r.from) : 0;
                    const newPhase = multiPhase && (ri === 0 || pIdx !== phaseIdxOf(sheet.rows[ri - 1].from));
                    const ph = sheet.phases[pIdx];
                    return (
                    <Fragment key={r.month}>
                    {newPhase && (
                      <tr className="border-t-2 border-ink-subtle/40 bg-surface">
                        <td colSpan={tableCols} className="px-2 py-2 font-semibold">
                          ระยะที่ {pIdx + 1}{" "}
                          <span className="font-normal text-ink-muted">
                            ตั้งแต่ {fmtSheetDate(ph.start)} ถึง {fmtSheetDate(ph.end)} · {formatBaht(ph.monthlyTotal)} บาท/เดือน
                          </span>
                        </td>
                      </tr>
                    )}
                    <tr className={cn("border-b border-divider last:border-0", r.month === sheet.summary.firstDueMonth && "bg-pastel-yellow font-semibold text-primary")}>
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
                        {r.diff === null ? "" : r.month === sheet.summary.firstDueMonth && sheet.summary.arrearsFrom ? formatBaht(sheet.summary.arrears) : formatBaht(r.diff)}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {r.due === null ? "" : r.note ? <span className="text-ink-muted">ยกเว้น{r.note === "OFFSET" ? " (หักลบ)" : ""}</span> : formatBaht(r.due)}
                        {r.month === sheet.summary.firstDueMonth && !r.note && sheet.summary.arrearsFrom && (
                          <span className="block text-xs font-normal opacity-75">
                            ({formatBaht(sheet.summary.arrears)} + {formatBaht(r.charge)})
                          </span>
                        )}
                      </td>
                    </tr>
                    </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
