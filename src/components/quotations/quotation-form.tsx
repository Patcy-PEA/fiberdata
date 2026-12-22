"use client";

import { Paperclip, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { FormSelect } from "@/components/ui/form-select";
import { loadBaseContractAction, type QuotationFormState } from "@/app/(app)/quotations/actions";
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
import { GuaranteeCard } from "@/components/quotations/guarantee-card";
import { NoteList } from "@/components/quotations/note-list";
import { buttonVariants } from "@/components/ui/button";
import { formatBaht } from "@/lib/billing";
import { SERVICE_TYPES } from "@/lib/contracts/labels";
import type { ContractFormOptions } from "@/lib/contracts/load-form";
import { NewRouteDialog } from "@/components/contracts/form/new-route-dialog";
import { pendingNewRoutes } from "@/lib/contracts/new-routes";
import { normNode } from "@/lib/contracts/routes";
import { computePhase, emptyLine, formatDmyInput, orderLinesBySection, parseDmyBE, toDmyBE, type PhaseDraft } from "@/lib/contracts/validate";
import { durationText } from "@/lib/quotations/billing-sheet";
import { diffDays } from "@/lib/billing";
import type { BaseContractInfo, ContractChoice } from "@/lib/quotations/base-contract";
import { shareNoteLines } from "@/lib/quotations/document";
import { summarizeGuarantee } from "@/lib/quotations/guarantee";
import { nextDayDmy, VAT_NOTE, type QuotationDraft, type QuotationPhaseDraft } from "@/lib/quotations/validate";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const field = cn(inputCls, "h-11");

const TYPE_OPTIONS: { value: QuotationDraft["revisionType"]; label: string }[] = [
  { value: "ORIGINAL", label: "สัญญาใหม่" },
  { value: "AMENDMENT", label: "ข้อตกลงแก้ไขเพิ่มเติม" },
  { value: "ATTACHMENT_CHANGE", label: "เอกสารแนบท้ายสัญญา" },
];

/** ลำดับช่องในหน้า: ข้อมูลใบเสนอก่อน แล้วค่อยระยะ/รายการตามลำดับบนลงล่าง */
const TOP_ORDER = ["customerId", "revisionType", "baseContractId", "enclosureNo", "note", "phases", "file"];
const topRank = (k: string) => {
  const i = TOP_ORDER.indexOf(k);
  return i >= 0 ? [i, 0, 0] : [TOP_ORDER.length, Number(k.match(/^phases\.(\d+)/)?.[1] ?? 0), 0];
};
function sortErrorKeys(errors: Record<string, string>): string[] {
  return Object.keys(errors).sort((a, b) => {
    const [ra, pa] = topRank(a);
    const [rb, pb] = topRank(b);
    return ra - rb || pa - pb || (a < b ? -1 : a > b ? 1 : 0);
  });
}
/** ป้ายบอกว่าข้อผิดพลาดอยู่ที่ไหน เช่น "ระยะที่ 2 · ถึงวันที่" */
function errorWhere(k: string): string {
  const LABEL: Record<string, string> = { customerId: "บริษัท", revisionType: "ประเภทใบเสนอ", baseContractId: "สัญญาที่จะแก้ไข", enclosureNo: "สิ่งที่ส่งมาด้วย", note: "หมายเหตุท้ายเอกสาร", file: "ไฟล์แนบ", phases: "รายการค่าบริการ" };
  if (LABEL[k]) return LABEL[k];
  const m = k.match(/^phases\.(\d+)\.(.+)$/);
  if (!m) return k;
  const pi = `ระยะที่ ${Number(m[1]) + 1}`;
  const rest = m[2];
  if (rest === "effectiveStart") return `${pi} · ตั้งแต่วันที่`;
  if (rest === "effectiveEnd") return `${pi} · ถึงวันที่`;
  const line = rest.match(/^lines\.(\d+)(?:\.(\w+))?$/);
  if (line) return `${pi} · รายการที่ ${Number(line[1]) + 1}`;
  if (rest === "lines") return `${pi} · รายการบริการ`;
  if (rest === "sectionNotes") return `${pi} · หมายเหตุ`;
  return pi;
}
/** หาองค์ประกอบของช่องที่ error (id ตรงชื่อ key; ไม่เจอให้ไล่หาแม่ เช่น phases.0.lines.1 → ส่วนของระยะนั้น) */
function anchorFor(k: string): HTMLElement | null {
  const parts = k.split(".");
  for (let n = parts.length; n > 0; n--) {
    const key = parts.slice(0, n).join(".");
    const el = document.getElementById(key) ?? document.querySelector<HTMLElement>(`[name="${key}"]`);
    if (el) return el;
  }
  const m = k.match(/^phases\.(\d+)/);
  return m ? document.getElementById(`phase-${m[1]}`) : null;
}
/** เลื่อนไปที่ช่องและโฟกัสช่องแรกที่กรอกได้ */
function focusKey(k: string) {
  const el = anchorFor(k);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  const field = el.matches("input,select,textarea,button") ? el : el.querySelector<HTMLElement>("input:not([type=hidden]),select,textarea,button,[role=combobox]");
  window.setTimeout(() => field?.focus({ preventScroll: true }), 300);
}

/**
 * ฟอร์มใบเสนอค่าบริการ — หน้าตาและรายการบริการแบบเดียวกับฟอร์มสัญญา (ServiceSection) แต่ไม่มีเลขสัญญา
 * ใช้ตรวจตัวเลขก่อนทำหนังสือ มท.: ระบุว่าเป็นสัญญาใหม่ / ข้อตกลงแก้ไข / เอกสารแนบท้าย (อ้างสัญญาเดิมได้) และสรุปหลักประกัน
 * ต่างจากสัญญา: วันที่ของระยะไม่บังคับ, ต้นทาง/ปลายทางพิมพ์ชื่อใหม่ได้ (เส้นทางใหม่สร้างในทะเบียนตอนบันทึกใบเสนอ)
 */
export function QuotationForm({
  options,
  contracts,
  initialBase = null,
  initial,
  action,
  cancelHref,
  attachFiles = false,
  fromConnection,
}: {
  options: ContractFormOptions;
  /** สัญญาที่เลือกแก้ไขได้ (ไม่รวมที่ยกเลิก) */
  contracts: ContractChoice[];
  /** สัญญาเดิมของใบเสนอที่เปิดแก้ไข (ไว้คำนวณหลักประกันทันที) */
  initialBase?: BaseContractInfo | null;
  initial: QuotationDraft;
  action: (prev: QuotationFormState, fd: FormData) => Promise<QuotationFormState>;
  cancelHref: string;
  /** แสดงช่องแนบไฟล์เอกสารที่เกี่ยวข้อง (ตอนสร้างใบเสนอ — ตอนแก้ไขแนบจากหน้ารายละเอียด) */
  attachFiles?: boolean;
  /** สร้างจากใบยืนยันการเชื่อมต่อ — ผูกใบเมื่อบันทึก */
  fromConnection?: string;
}) {
  const [files, setFiles] = useState<File[]>([]);
  // ไฟล์เก็บใน state (ฟอร์มถูกรีเซ็ตเมื่อ action จบ แม้ตรวจไม่ผ่าน) แล้วเติมเข้า FormData ตอนส่ง
  const [state, formAction, pending] = useActionState((prev: QuotationFormState, fd: FormData) => {
    for (const f of files) fd.append("file", f);
    return action(prev, fd);
  }, {});
  const errors = state.errors ?? {};
  const errorKeys = sortErrorKeys(errors);
  // ส่งแล้วผิด → เลื่อนไปช่องแรกที่ผิด
  useEffect(() => {
    const ks = sortErrorKeys(state.errors ?? {});
    if (!state.message && ks.length) focusKey(ks[0]);
  }, [state]);
  const [q, setQ] = useState<QuotationDraft>(() => ({ ...initial, phases: initial.phases.map((p) => ({ ...p, lines: orderLinesBySection(p.lines) })) }));
  const newRoutes = pendingNewRoutes(q.phases.flatMap((p) => p.lines), options);
  const initialJson = useRef(JSON.stringify(q));
  const [customers, setCustomers] = useState(options.customers);
  const [points, setPoints] = useState(options.points);
  const [siteNames, setSiteNames] = useState(options.siteNames);
  const [quick, setQuick] = useState<{ target: "customer" } | { target: "partner"; pi: number; li: number } | null>(null);
  const [quickName, setQuickName] = useState("");
  const [confirmNew, setConfirmNew] = useState(false);
  const [base, setBase] = useState<BaseContractInfo | null>(initialBase);
  const [loadingBase, startBase] = useTransition();
  const [baseMissing, setBaseMissing] = useState(false);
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

  const isNew = q.revisionType === "ORIGINAL";
  const pickType = (revisionType: QuotationDraft["revisionType"]) => {
    setQ((d) => (revisionType === "ORIGINAL" ? { ...d, revisionType, baseContractId: "" } : { ...d, revisionType }));
    if (revisionType === "ORIGINAL") setBase(null);
  };
  const pickContract = (baseContractId: string) => {
    setQ((d) => ({ ...d, baseContractId }));
    setBase(null);
    setBaseMissing(false);
    if (!baseContractId) return;
    startBase(async () => {
      const info = await loadBaseContractAction(baseContractId);
      setBase(info);
      setBaseMissing(!info);
      // ฉบับล่าสุดเป็นเอกสารแนบท้าย → ต้องเป็นเอกสารแนบท้ายต่อ
      if (info?.latestRevisionType === "ATTACHMENT_CHANGE") setQ((d) => (d.revisionType === "AMENDMENT" ? { ...d, revisionType: "ATTACHMENT_CHANGE" } : d));
    });
  };
  /** ดึงรายการบริการของระยะที่มีผลปัจจุบันจากสัญญาเดิมมาเป็นระยะแรก (วันสิ้นสุด = ของสัญญาเดิม; วันเริ่มเว้นว่างให้กรอกวันที่มีผลของฉบับใหม่) */
  const pullCurrent = () => {
    if (!base?.current) return;
    const has = q.phases.some((p) => p.lines.length);
    if (has && !window.confirm("แทนที่รายการบริการที่กรอกไว้ด้วยรายการจากสัญญาเดิมใช่ไหม?")) return;
    const { lines } = base.current.phase;
    setQ((d) => ({ ...d, phases: [{ effectiveStart: "", effectiveEnd: toDmyBE(base.endDate), sectionNotes: {}, lines: orderLinesBySection(lines.map((l) => ({ ...l }))) }] }));
  };
  const customerContracts = contracts.filter((c) => c.customerId === q.customerId);
  const guarantee = summarizeGuarantee({
    phases: q.phases.map((p) => ({ start: p.effectiveStart.trim() ? parseDmyBE(p.effectiveStart) : null, end: p.effectiveEnd.trim() ? parseDmyBE(p.effectiveEnd) : null, monthlyTotal: computePhase(p.lines).total.toFixed(2) })),
    contractEnd: null,
    base: !isNew && base ? { endDate: base.endDate, revisions: base.revisions, guaranteeAmount: base.guaranteeAmount } : null,
    nextRevisionNo: base?.nextRevisionNo ?? 0,
  });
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
      {fromConnection && <input type="hidden" name="fromConnection" value={fromConnection} />}
      <input type="hidden" name="payload" value={JSON.stringify(q)} />
      {state.message ? <FormMessage message={state.message} /> : null}
      {!state.message && errorCount > 0 && (
        <div role="alert" className="rounded-control border border-danger/25 bg-danger/5 px-4 py-3 text-sm text-danger">
          <p>ข้อมูลยังไม่ครบหรือไม่ถูกต้อง {errorCount} จุด — กดรายการเพื่อไปยังช่องนั้น</p>
          <ul className="mt-2 space-y-1">
            {errorKeys.map((k) => (
              <li key={k}>
                <button type="button" onClick={() => focusKey(k)} className="text-left underline-offset-2 hover:underline">
                  <span className="font-semibold">{errorWhere(k)}</span>: {errors[k]}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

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
              onChange={(customerId) => {
                // เปลี่ยนบริษัท → ล้างสัญญาที่เลือกไว้ (และข้อมูลสรุปของสัญญานั้น)
                if (customerId !== q.customerId) {
                  setBase(null);
                  setBaseMissing(false);
                }
                // บริษัทหลักต้องไม่เป็นคู่ใช้ร่วมของแถวใด
                setQ((d) => ({ ...d, customerId, baseContractId: d.customerId === customerId ? d.baseContractId : "", phases: d.phases.map((p) => ({ ...p, lines: p.lines.map((l) => ({ ...l, sharedWith: l.sharedWith.filter((x) => x !== customerId) })) })) }));
              }}
              onCreate={(name) => {
                setQuickName(name);
                setQuick({ target: "customer" });
              }}
              invalid={!!errors.customerId}
              describedBy={errors.customerId ? "customerId-error" : undefined}
            />
          </Field>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span id="revisionType-label" className="text-sm font-medium">
              ใบเสนอนี้เพื่อจัดทำ
            </span>
            <div id="revisionType" role="radiogroup" aria-labelledby="revisionType-label" className="flex flex-wrap gap-2">
              {TYPE_OPTIONS.map((o) => (
                <label
                  key={o.value}
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-3.5 text-sm font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring",
                    o.value === "AMENDMENT" && base?.latestRevisionType === "ATTACHMENT_CHANGE" && "cursor-not-allowed opacity-50",
                    q.revisionType === o.value ? "border-primary bg-brand-purple-soft text-primary" : "border-input bg-surface text-ink hover:border-brand-purple/40",
                  )}
                >
                  <input type="radio" name="revisionTypeRadio" value={o.value} checked={q.revisionType === o.value} disabled={o.value === "AMENDMENT" && base?.latestRevisionType === "ATTACHMENT_CHANGE"} onChange={() => pickType(o.value)} className="sr-only" />
                  {o.label}
                </label>
              ))}
            </div>
            {errors.revisionType && <p className="text-sm text-danger">{errors.revisionType}</p>}
          </div>
          {isNew ? null : (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <label htmlFor="baseContractId" className="text-sm font-medium">
                สัญญาที่จะแก้ไข<span className="text-danger" aria-hidden="true"> *</span>
              </label>
              <FormSelect
                id="baseContractId"
                value={q.baseContractId}
                disabled={!q.customerId}
                aria-invalid={!!errors.baseContractId}
                onChange={(e) => pickContract(e.target.value)}
                className={cn(field, "disabled:opacity-60")}
              >
                <option value="">{q.customerId ? (customerContracts.length ? "เลือกสัญญา" : "บริษัทนี้ยังไม่มีสัญญาในระบบ") : "เลือกบริษัทก่อน"}</option>
                {customerContracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.contractNo}
                  </option>
                ))}
              </FormSelect>
              {errors.baseContractId && <p className="text-sm text-danger">{errors.baseContractId}</p>}
              {loadingBase && <p className="text-sm text-ink-muted">กำลังดึงข้อมูลสัญญา…</p>}
              {baseMissing && <p className="text-sm text-danger">ไม่พบข้อมูลสัญญานี้</p>}
              {base && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-control bg-brand-purple-soft px-3.5 py-2.5 text-sm">
                  <p>
                    เอกสารนี้จะเป็น{" "}
                    <span className="font-semibold text-primary">
                      {TYPE_OPTIONS.find((o) => o.value === q.revisionType)?.label} ครั้งที่ {base.nextRevisionNo}
                    </span>{" "}
                    ของสัญญา {base.contractNo}
                    <span className="text-ink-muted"> (ต่อจาก{base.latestLabel} — เลขครั้งนับต่อเนื่องทั้งข้อตกลงแก้ไขและเอกสารแนบท้าย)</span>
                  </p>
                  {base.current && (
                    <button type="button" onClick={pullCurrent} className={buttonVariants({ variant: "outline" })}>
                      ดึงรายการบริการปัจจุบัน ({base.current.label})
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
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
        <section key={pi} id={`phase-${pi}`} aria-labelledby={`phase-${pi}-title`} className={cn(card, "overflow-hidden")}>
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
              <Field id={`phases.${pi}.effectiveStart`} label="ตั้งแต่วันที่" required error={errors[`phases.${pi}.effectiveStart`]}>
                <input {...fp(`phases.${pi}.effectiveStart`, errors)} value={p.effectiveStart} onChange={(e) => setPhase(pi, { ...p, effectiveStart: formatDmyInput(e.target.value) })} placeholder="วว/ดด/ปปปป" className={cn(smallInput, "tabular-nums")} />
              </Field>
              <Field id={`phases.${pi}.effectiveEnd`} label="ถึงวันที่" required hint={pi === q.phases.length - 1 ? "ระยะสุดท้าย = วันสิ้นสุดสัญญา" : undefined} error={errors[`phases.${pi}.effectiveEnd`]}>
                <input {...fp(`phases.${pi}.effectiveEnd`, errors)} value={p.effectiveEnd} onChange={(e) => setEnd(pi, formatDmyInput(e.target.value))} placeholder="วว/ดด/ปปปป" className={cn(smallInput, "tabular-nums")} />
              </Field>
            </div>
            {(() => {
              const a = parseDmyBE(p.effectiveStart);
              const b = parseDmyBE(p.effectiveEnd);
              if (!a || !b || b < a) return null;
              return (
                <p className="text-sm text-ink-muted">
                  ระยะเวลา <span className="font-semibold tabular-nums text-ink">{durationText(a, b)}</span>
                  <span className="tabular-nums"> ({diffDays(a, b) + 1} วัน)</span>
                </p>
              );
            })()}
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

      {q.phases.length > 1 && (() => {
        const a = parseDmyBE(q.phases[0].effectiveStart);
        const b = parseDmyBE(q.phases.at(-1)!.effectiveEnd);
        if (!a || !b || b < a) return null;
        return (
          <p className="text-sm text-ink-muted">
            ระยะเวลารวมทั้งใบเสนอ <span className="font-semibold tabular-nums text-ink">{durationText(a, b)}</span>
            <span className="tabular-nums"> ({diffDays(a, b) + 1} วัน)</span>
          </p>
        );
      })()}
      <button
        type="button"
        onClick={() => {
          const last = q.phases.at(-1);
          const start = nextDayDmy(last?.effectiveEnd ?? "");
          if (start) autoStart.current.set(q.phases.length, start);
          setQ({ ...q, phases: [...q.phases, { effectiveStart: start, effectiveEnd: "", lines: last ? last.lines.map((l) => ({ ...l })) : [], sectionNotes: { ...last?.sectionNotes } }] });
        }}
        className={cn(buttonVariants({ variant: "outline", size: "lg" }), "self-start")}
      >
        <Plus aria-hidden="true" /> เพิ่มระยะ
      </button>

      {(isNew || base) && <GuaranteeCard summary={guarantee} base={!isNew && base ? { contractNo: base.contractNo, nextRevisionNo: base.nextRevisionNo } : null} />}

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

      <div className="flex flex-wrap items-center justify-end gap-3">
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
