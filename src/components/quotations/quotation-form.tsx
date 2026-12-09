"use client";

import { Paperclip, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import type { QuotationFormState } from "@/app/(app)/quotations/actions";
import { SERVICE_TINT } from "@/components/contracts/badges";
import { fp, smallInput } from "@/components/contracts/form/bits";
import { sectionsOf } from "@/components/contracts/form/contract-form";
import { CustomerCombobox } from "@/components/contracts/form/customer-combobox";
import { QuickCustomerSheet } from "@/components/contracts/form/quick-customer-sheet";
import { QuickSiteSheet } from "@/components/contracts/form/quick-site-sheet";
import { ServiceSection } from "@/components/contracts/form/service-section";
import { CancelButton } from "@/components/customers/cancel-button";
import { Field, FormMessage, inputCls } from "@/components/customers/form-bits";
import { ACCEPT, FILE_HINT, formatSize } from "@/components/fiber/file-bits";
import { NoteList } from "@/components/quotations/note-list";
import { buttonVariants } from "@/components/ui/button";
import { formatBaht } from "@/lib/billing";
import { SERVICE_TYPES } from "@/lib/contracts/labels";
import type { ContractFormOptions } from "@/lib/contracts/load-form";
import { NewRouteDialog } from "@/components/contracts/form/new-route-dialog";
import { pendingNewRoutes } from "@/lib/contracts/new-routes";
import { normNode } from "@/lib/contracts/routes";
import { computePhase, emptyLine, formatDmyInput, orderLinesBySection, type PhaseDraft } from "@/lib/contracts/validate";
import { shareNoteLines } from "@/lib/quotations/document";
import { nextDayDmy, VAT_NOTE, type QuotationDraft, type QuotationPhaseDraft } from "@/lib/quotations/validate";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const field = cn(inputCls, "h-11");

/**
 * ฟอร์มใบเสนอค่าบริการ — หน้าตาและรายการบริการแบบเดียวกับฟอร์มสัญญา (ServiceSection) แต่ไม่มีเลขสัญญา/หลักประกัน
 * ต่างจากสัญญา: วันที่ของระยะไม่บังคับ, ต้นทาง/ปลายทางพิมพ์ชื่อใหม่ได้ (เส้นทางใหม่สร้างในทะเบียนตอนบันทึกใบเสนอ)
 */
export function QuotationForm({
  options,
  initial,
  action,
  cancelHref,
  attachFiles = false,
}: {
  options: ContractFormOptions;
  initial: QuotationDraft;
  action: (prev: QuotationFormState, fd: FormData) => Promise<QuotationFormState>;
  cancelHref: string;
  /** แสดงช่องแนบไฟล์เอกสารที่เกี่ยวข้อง (ตอนสร้างใบเสนอ — ตอนแก้ไขแนบจากหน้ารายละเอียด) */
  attachFiles?: boolean;
}) {
  const [files, setFiles] = useState<File[]>([]);
  // ไฟล์เก็บใน state (ฟอร์มถูกรีเซ็ตเมื่อ action จบ แม้ตรวจไม่ผ่าน) แล้วเติมเข้า FormData ตอนส่ง
  const [state, formAction, pending] = useActionState((prev: QuotationFormState, fd: FormData) => {
    for (const f of files) fd.append("file", f);
    return action(prev, fd);
  }, {});
  const errors = state.errors ?? {};
  const [q, setQ] = useState<QuotationDraft>(() => ({ ...initial, phases: initial.phases.map((p) => ({ ...p, lines: orderLinesBySection(p.lines) })) }));
  const newRoutes = pendingNewRoutes(q.phases.flatMap((p) => p.lines), options);  const initialJson = useRef(JSON.stringify(q));
  const [customers, setCustomers] = useState(options.customers);
  const [points, setPoints] = useState(options.points);
  const [siteNames, setSiteNames] = useState(options.siteNames);
  const [quick, setQuick] = useState<{ target: "customer" } | { target: "partner"; pi: number; li: number } | null>(null);
  const [quickName, setQuickName] = useState("");
  const [confirmNew, setConfirmNew] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const [quickSite, setQuickSite] = useState<{ pi: number; li: number; end: "origin" | "destination"; name: string } | null>(null);

  // วันเริ่มของระยะถัดไปตั้งให้อัตโนมัติ = วันถัดจาก "ถึงวันที่" ของระยะก่อน — จำค่าที่ตั้งให้ไว้ (ระยะ → วันที่) เพื่อตามต่อได้เฉพาะช่องที่ผู้ใช้ยังไม่ได้แก้เอง
  const autoStart = useRef(new Map<number, string>());
  // ไม่เขียน ref ใน updater ของ setQ (React เรียก updater ซ้ำใน StrictMode แล้วค่าที่จำไว้จะเพี้ยน) — คำนวณจาก q ตรงนี้แล้วตั้งค่าครั้งเดียว
  const setEnd = (pi: number, value: string) => {
    const next = nextDayDmy(value);
    setQ({
      ...q,
      phases: q.phases.map((p, j) => {
        if (j === pi) return { ...p, effectiveEnd: value };
        const follows = j === pi + 1 && !!next && (!p.effectiveStart.trim() || p.effectiveStart === autoStart.current.get(j));
        if (!follows) return p;
        autoStart.current.set(j, next);
        return { ...p, effectiveStart: next };
      }),
    });
  };
  const setPhase = (i: number, next: QuotationPhaseDraft) => setQ((d) => ({ ...d, phases: d.phases.map((p, j) => (j === i ? next : p)) }));
  const setLine = (pi: number, li: number, patch: Partial<PhaseDraft["lines"][number]>) =>
    setQ((d) => ({ ...d, phases: d.phases.map((p, i) => (i !== pi ? p : { ...p, lines: p.lines.map((l, j) => (j !== li ? l : { ...l, ...patch })) })) }));

  const onQuickCreated = (c: { id: string; companyName: string; regionIds?: string[] }) => {
    setCustomers((cs) => [...cs.filter((x) => x.id !== c.id), { ...c, regionIds: c.regionIds ?? [] }].sort((a, b) => a.companyName.localeCompare(b.companyName, "th")));
    if (quick?.target === "customer") setQ((d) => ({ ...d, customerId: c.id }));
    else if (quick) {
      const l = q.phases[quick.pi].lines[quick.li];
      setLine(quick.pi, quick.li, { sharedWith: [...l.sharedWith.filter((x) => x !== c.id), c.id] });
    }
    setQuick(null);
  };
  const onSiteCreated = (name: string) => {
    if (!quickSite) return;
    const add = (ps: string[]) => [...ps.filter((p) => normNode(p) !== normNode(name)), name].sort((a, b) => a.localeCompare(b, "th"));
    setPoints(add);
    setSiteNames(add);
    setLine(quickSite.pi, quickSite.li, { [quickSite.end]: name, fiberSegmentId: "", conduitRouteId: "", bandwidthRouteId: "" });
    setQuickSite(null);
  };

  const totals = q.phases.map((p) => computePhase(p.lines).total);
  const multi = q.phases.length > 1;
  const errorCount = Object.keys(errors).length;

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-5">
      <input type="hidden" name="payload" value={JSON.stringify(q)} />
      <FormMessage message={state.message ?? (errorCount ? `ข้อมูลยังไม่ครบหรือไม่ถูกต้อง ${errorCount} จุด — ตรวจช่องที่มีข้อความสีแดง` : undefined)} />

      <section aria-labelledby="q-title" className={cn(card, "px-5 py-5 sm:px-6")}>
        <h2 id="q-title" className="mb-4 text-lg font-semibold">
          ข้อมูลใบเสนอ
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="customerId" label="บริษัท" required hint="เช่น บริษัท ลูมินัส เอ็นเนอร์ยี จำกัด" error={errors.customerId} className="sm:col-span-2">
            <CustomerCombobox
              id="customerId"
              customers={customers}
              value={q.customerId}
              onChange={(customerId) =>
                // บริษัทหลักต้องไม่เป็นคู่ใช้ร่วมของแถวใด
                setQ((d) => ({ ...d, customerId, phases: d.phases.map((p) => ({ ...p, lines: p.lines.map((l) => ({ ...l, sharedWith: l.sharedWith.filter((x) => x !== customerId) })) })) }))
              }
              onCreate={(name) => {
                setQuickName(name);
                setQuick({ target: "customer" });
              }}
              invalid={!!errors.customerId}
              describedBy={errors.customerId ? "customerId-error" : undefined}
            />
          </Field>
          <Field id="letterNo" label="เลขที่หนังสือ (มท.)" hint="ไม่บังคับ · ใส่เฉพาะเลข เช่น 5303.14/" error={errors.letterNo}>
            <input {...fp("letterNo", errors)} placeholder="5303.14/1234" value={q.letterNo} onChange={(e) => setQ({ ...q, letterNo: e.target.value })} maxLength={60} className={field} />
          </Field>
          <Field id="letterDate" label="วันที่หนังสือ" hint="วว/ดด/ปปปป (พ.ศ.)" error={errors.letterDate}>
            <input {...fp("letterDate", errors)} value={q.letterDate} onChange={(e) => setQ({ ...q, letterDate: formatDmyInput(e.target.value) })} placeholder="08/12/2569" className={cn(field, "tabular-nums")} />
          </Field>
          <Field id="enclosureNo" label="สิ่งที่ส่งมาด้วย ลำดับที่" error={errors.enclosureNo}>
            <input {...fp("enclosureNo", errors)} value={q.enclosureNo} onChange={(e) => setQ({ ...q, enclosureNo: e.target.value })} inputMode="numeric" className={cn(field, "tabular-nums")} />
          </Field>
          <Field id="note" label="หมายเหตุท้ายเอกสาร" hint="ไม่บังคับ — พิมพ์ท้ายเอกสารรายละเอียดค่าบริการ" error={errors.note} className="sm:col-span-2">
            <textarea {...fp("note", errors)} value={q.note} onChange={(e) => setQ({ ...q, note: e.target.value })} rows={2} maxLength={1000} className={cn(inputCls, "min-h-20 py-2.5")} />
          </Field>
        </div>
      </section>

      {errors.phases && <p className="text-sm text-danger">{errors.phases}</p>}
      {q.phases.map((p, pi) => (
        <section key={pi} aria-labelledby={`phase-${pi}-title`} className={cn(card, "overflow-hidden")}>
          <div className="flex flex-col gap-3 border-b border-divider px-5 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <h2 id={`phase-${pi}-title`} className="mr-auto text-lg font-semibold">
                {multi ? `ระยะที่ ${pi + 1}` : "รายการค่าบริการ"}
              </h2>
              {multi && (
                <button
                  type="button"
                  onClick={() => {
                    autoStart.current.clear(); // เลขระยะเลื่อน — เริ่มตามต่ออัตโนมัติใหม่เฉพาะช่องที่ว่าง
                    setQ({ ...q, phases: q.phases.filter((_, j) => j !== pi) });
                  }}
                  aria-label={`ลบระยะที่ ${pi + 1}`}
                  className="flex size-10 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-danger/5 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field id={`phases.${pi}.effectiveStart`} label="ตั้งแต่วันที่" required={multi} hint={multi ? undefined : "ไม่บังคับเมื่อมีระยะเดียว"} error={errors[`phases.${pi}.effectiveStart`]}>
                <input {...fp(`phases.${pi}.effectiveStart`, errors)} value={p.effectiveStart} onChange={(e) => setPhase(pi, { ...p, effectiveStart: formatDmyInput(e.target.value) })} placeholder="วว/ดด/ปปปป" className={cn(smallInput, "tabular-nums")} />
              </Field>
              <Field id={`phases.${pi}.effectiveEnd`} label="ถึงวันที่" hint="ว่าง = “เป็นต้นไป”" error={errors[`phases.${pi}.effectiveEnd`]}>
                <input {...fp(`phases.${pi}.effectiveEnd`, errors)} value={p.effectiveEnd} onChange={(e) => setEnd(pi, formatDmyInput(e.target.value))} placeholder="วว/ดด/ปปปป" className={cn(smallInput, "tabular-nums")} />
              </Field>
            </div>
          </div>
          <div className="flex flex-col gap-3 px-5 py-4 sm:px-6">
            {/* เตือนไม่บล็อกการกรอก: วันที่ใช้บริการควรกรอกก่อนรายการค่าบริการด้านล่าง */}
            {!p.effectiveStart.trim() && (
              <p role="status" className="flex items-start gap-2.5 rounded-xl border border-brand-gold/50 bg-brand-gold/10 px-4 py-3 text-sm leading-relaxed">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-brand-gold" aria-hidden="true" />
                <span>
                  <span className="font-semibold">กรอกวันที่ก่อน</span> — ระบุ “ตั้งแต่วันที่” (และ “ถึงวันที่” ถ้ามี) ด้านบนให้เรียบร้อย แล้วค่อยกรอกรายละเอียดรายการค่าบริการ
                </span>
              </p>
            )}
            {errors[`phases.${pi}.lines`] && <p className="text-sm text-danger">{errors[`phases.${pi}.lines`]}</p>}
            {sectionsOf(p.lines).map((s, si) => {
              const shared = shareNoteLines(s.lines, Object.fromEntries(customers.map((c) => [c.id, c.companyName])));
              return (
              <div key={s.type} className="flex flex-col gap-2">
              <ServiceSection
                type={s.type}
                no={si + 1}
                lines={s.lines}
                startIndex={s.start}
                pathPrefix={`phases.${pi}.lines`}
                errors={errors}
                segments={options.segments}
                ductRoutes={options.ductRoutes}
                bandwidthRoutes={options.bandwidthRoutes}
                points={points}
                siteNames={siteNames}
                customers={customers}
                mainCustomerId={q.customerId}
                onCreatePartner={(k, name) => {
                  setQuickName(name);
                  setQuick({ target: "partner", pi, li: s.start + k });
                }}
                onCreateSite={(k, end, name) => setQuickSite({ pi, li: s.start + k, end, name })}
                onChange={(next) => setPhase(pi, { ...p, lines: orderLinesBySection([...p.lines.slice(0, s.start), ...next, ...p.lines.slice(s.start + s.lines.length)]) })}
                onRemove={() => setPhase(pi, { ...p, lines: p.lines.filter((l) => l.serviceType !== s.type) })}
              />
              <Field
                id={`phases.${pi}.sectionNotes.${s.type}`}
                label={`หมายเหตุใต้ตาราง ${si + 1}.`}
                error={errors[`phases.${pi}.sectionNotes`]}
              >
                <NoteList
                  id={`phases.${pi}.sectionNotes.${s.type}`}
                  value={p.sectionNotes?.[s.type] ?? [...shared, VAT_NOTE].join("\n")}
                  suggested={shared}
                  onChange={(v) => setPhase(pi, { ...p, sectionNotes: { ...p.sectionNotes, [s.type]: v } })}
                />
              </Field>
              </div>
              );
            })}
            {p.lines.length === 0 && <p className="text-sm text-ink-muted">เลือกหมวดบริการด้านล่าง แล้วเลือกเส้นทางที่มีในระบบหรือพิมพ์ต้นทาง/ปลายทาง</p>}
            <div role="group" aria-label="เพิ่มหมวดบริการ" className="flex flex-wrap items-center gap-2">
              {SERVICE_TYPES.filter((t) => t.value !== "WAVELENGTH" && !p.lines.some((l) => l.serviceType === t.value)).map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setPhase(pi, { ...p, lines: [...p.lines, { ...emptyLine(t.value), cableType: t.value === "DARK_FIBER" ? "ADSS" : "" }] })}
                  aria-label={`เพิ่มหมวด ${t.label}`}
                  className={cn("inline-flex min-h-10 items-center rounded-control border px-3 text-sm font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring", SERVICE_TINT[t.value])}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-primary/10 px-5 py-3 text-sm text-primary sm:px-6">
            <span className="font-semibold">รวมค่าบริการ{multi ? `ระยะที่ ${pi + 1}` : ""}</span>
            <span className="ml-auto whitespace-nowrap tabular-nums">
              <span className="text-base font-semibold">{formatBaht(totals[pi])}</span>
              <span className="text-primary/70"> บาท/เดือน (ไม่รวม VAT)</span>
            </span>
          </p>
        </section>
      ))}

      {attachFiles && (
        <section aria-labelledby="q-files" className={cn(card, "px-5 py-4 sm:px-6")}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="q-files" className="text-lg font-semibold">
                ไฟล์แนบ
              </h2>
              <p className="text-sm text-ink-muted">เอกสารที่เกี่ยวข้อง แนบได้หลายไฟล์ · {FILE_HINT} (ไม่บังคับ)</p>
            </div>
            <label className={cn(buttonVariants({ variant: "outline" }), "cursor-pointer")}>
              <Paperclip aria-hidden="true" /> เลือกไฟล์
              <input
                type="file"
                multiple
                accept={ACCEPT}
                className="sr-only"
                onChange={(e) => {
                  setFiles((cur) => [...cur, ...Array.from(e.target.files ?? [])]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
          {errors.file && (
            <p role="alert" className="mt-2 text-sm text-danger">
              {errors.file}
            </p>
          )}
          {files.length > 0 && (
            <ul className="mt-3 divide-y divide-divider rounded-control border border-border">
              {files.map((f, i) => (
                <li key={`${f.name}-${i}`} className="flex items-center gap-3 px-3 py-2">
                  <span className="min-w-0 flex-1 break-words text-sm font-medium">{f.name}</span>
                  <span className="shrink-0 text-sm text-ink-muted">{formatSize(f.size)}</span>
                  <button
                    type="button"
                    onClick={() => setFiles(files.filter((_, k) => k !== i))}
                    aria-label={`เอาไฟล์ ${f.name} ออก`}
                    className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-brand-purple-soft hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => {
            const last = q.phases.at(-1);
            const start = nextDayDmy(last?.effectiveEnd ?? "");
            if (start) autoStart.current.set(q.phases.length, start);
            setQ({ ...q, phases: [...q.phases, { effectiveStart: start, effectiveEnd: "", lines: last ? last.lines.map((l) => ({ ...l })) : [], sectionNotes: { ...last?.sectionNotes } }] });
          }}
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          <Plus aria-hidden="true" /> เพิ่มระยะ
        </button>
        <div className="flex flex-wrap justify-end gap-2">
          <CancelButton href={cancelHref} isDirty={() => JSON.stringify(q) !== initialJson.current} />
          <button
            type="submit"
            disabled={pending}
            onClick={(e) => {
              // เส้นทางใหม่จะถูกสร้างในทะเบียนตอนบันทึก → สรุปให้ยืนยันก่อน (เหมือนฟอร์มสัญญา)
              if (newRoutes.length) {
                e.preventDefault();
                setConfirmNew(true);
              }
            }}
            className={buttonVariants({ size: "lg" })}
          >
            {pending ? "กำลังบันทึก…" : "บันทึก"}
          </button>
        </div>
      </div>

      <NewRouteDialog
        owner="ใบเสนอนี้"
        routes={newRoutes}
        open={confirmNew && newRoutes.length > 0}
        onClose={() => setConfirmNew(false)}
        onConfirm={() => {
          setConfirmNew(false);
          formRef.current?.requestSubmit();
        }}
      />
      <QuickSiteSheet open={!!quickSite} initialName={quickSite?.name ?? ""} siteOptions={options.siteOptions} onClose={() => setQuickSite(null)} onCreated={onSiteCreated} />
      <QuickCustomerSheet open={!!quick} initialName={quickName} customers={customers} locations={options.locations} onClose={() => setQuick(null)} onCreated={onQuickCreated} />
    </form>
  );
}
