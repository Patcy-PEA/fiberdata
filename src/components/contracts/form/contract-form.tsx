"use client";

import { Plus, Trash2 } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import type { ContractFormState } from "@/app/(app)/contracts/actions";
import { CancelButton } from "@/components/customers/cancel-button";
import { Field, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import type { RevisionType, ServiceType } from "@/generated/prisma/enums";
import { formatBaht, type RevisionInput } from "@/lib/billing";
import { GUARANTEE_TYPE_LABEL, REVISION_TYPE_LABEL, SERVICE_TYPES } from "@/lib/contracts/labels";
import type { ContractFormOptions } from "@/lib/contracts/load-form";
import { routeCoreOverflow, type SegmentLite } from "@/lib/contracts/routes";
import {
  computePhase,
  contractValueWith,
  emptyLine,
  emptyPhase,
  orderLinesBySection,
  parseDmyBE,
  UNIT_OF,
  type LineDraft,
  suggestedGuarantee,
  type AttachmentDraft,
  type ContractHeaderDraft,
  type PhaseDraft,
  type RevisionDraft,
} from "@/lib/contracts/validate";
import { cn } from "@/lib/utils";
import { SERVICE_TINT } from "../badges";
import { CustomerCombobox } from "./customer-combobox";
import { QuickCustomerSheet } from "./quick-customer-sheet";
import { fp, smallInput } from "./bits";
import { PdfPane } from "./pdf-pane";
import { ServiceSection } from "./service-section";

const card = "rounded-card border border-border bg-card shadow-card";
const field = cn(inputCls, "h-11");

type Props = {
  options: ContractFormOptions;
  cancelHref: string;
  submitLabel: string;
  action: (prev: ContractFormState, fd: FormData) => Promise<ContractFormState>;
} & (
  | { mode: "create"; initialHeader?: Partial<ContractHeaderDraft> }
  | { mode: "revise"; nextRevisionNo: number; previous: RevisionInput[]; initialPhases: PhaseDraft[]; customerId: string }
  /** แก้ไขข้อมูลที่กรอกผิดของฉบับเดิม — ไม่แตะหัวสัญญา (แก้หัวสัญญาที่แผง "แก้ไข" ในหน้ารายละเอียด) */
  | { mode: "edit"; revisionNo: number; previous: RevisionInput[]; initialRevision: RevisionDraft; customerId: string }
);

/** ระยะเวลาชำระไม่แสดงในฟอร์ม — ใช้ค่าตั้งต้น 45 วันเสมอ (REQUIREMENTS §5) */
const EMPTY_HEADER: ContractHeaderDraft = { contractNo: "", customerId: "", guaranteeType: "E_LG", regionId: "", autoRenewYears: "3", paymentDays: "45", note: "" };

/** แบ่งรายการของระยะ (เรียงเป็นหมวดแล้ว) เป็นหมวด พร้อม index เริ่มต้นของหมวดในรายการทั้งระยะ */
function sectionsOf(lines: LineDraft[]) {
  const out: { type: ServiceType; start: number; lines: LineDraft[] }[] = [];
  lines.forEach((l, i) => {
    if (!l.serviceType) return;
    const last = out.at(-1);
    if (last && last.type === l.serviceType) last.lines.push(l);
    else out.push({ type: l.serviceType, start: i, lines: [l] });
  });
  return out;
}

export function ContractForm(props: Props) {
  const { options, cancelHref, submitLabel } = props;
  const [state, formAction, pending] = useActionState(props.action, {});
  const errors = state.errors ?? {};

  // ต้นฉบับแสดงส่วนข้อมูลสัญญา (สร้างใหม่ / แก้ไขข้อมูลต้นฉบับ) · ฉบับเปลี่ยนแปลงแสดงส่วนประเภทเอกสาร
  const showHeader = props.mode === "create";
  /** แก้ไขต้นฉบับ (ครั้งที่ 0) — ไม่มีให้เลือกประเภทการแก้ไข */
  const isOriginal = props.mode === "edit" && props.initialRevision.revisionType === "ORIGINAL";
  const [header, setHeader] = useState<ContractHeaderDraft>(() => ({
    ...EMPTY_HEADER,
    ...(props.mode === "create" ? props.initialHeader : {}),
  }));
  const [reason, setReason] = useState("");
  const [rev, setRev] = useState<RevisionDraft>(() =>
    props.mode === "edit"
      ? { ...props.initialRevision, phases: props.initialRevision.phases.map((p) => ({ ...p, lines: orderLinesBySection(p.lines.filter((l) => l.serviceType)) })) }
      : {
          revisionType: props.mode === "create" ? "ORIGINAL" : "AMENDMENT",
          signedDate: "",
          documentRefs: "",
          note: "",
          guaranteeAmount: "",
          // รายการเรียงเป็นหมวดตามประเภทบริการเสมอ — ลำดับที่แสดง = ลำดับที่บันทึก = index ของ error จาก server
          // ระยะใหม่เริ่มไม่มีรายการ (ผู้ใช้เลือกหมวดเอง) — รายการที่ยังไม่มีประเภทไม่มีที่แสดงในหน้านี้จึงไม่ตั้งต้นไว้
          phases: (props.mode === "revise" && props.initialPhases.length ? props.initialPhases : [emptyPhase()]).map((p) => ({
            ...p,
            lines: orderLinesBySection(p.lines.filter((l) => l.serviceType)),
          })),
        },
  );
  // รายชื่อคู่สัญญาอยู่ใน state เพื่อให้บริษัทที่เพิ่งเพิ่มจากฟอร์มนี้ขึ้นในทั้งสองช่องเลือกทันที (ไม่ reload ฟอร์ม)
  const [customers, setCustomers] = useState(options.customers);
  const [quick, setQuick] = useState<{ target: "customer" } | { target: "partner"; pi: number; li: number } | null>(null);
  const [quickName, setQuickName] = useState("");
  const openQuick = (q: NonNullable<typeof quick>, name: string) => {
    setQuickName(name);
    setQuick(q);
  };
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([]);
  const initial = useRef(JSON.stringify({ header, rev, attachments, reason }));
  const isDirty = () => JSON.stringify({ header, rev, attachments, reason }) !== initial.current;

  // คู่สัญญาหลักของสัญญา — ไม่ให้เป็นคู่ใช้ร่วมของแถวใด
  const mainCustomerId = props.mode === "create" || showHeader ? header.customerId : props.customerId;
  /** เอาบริษัทออกจากคู่ใช้ร่วมของทุกแถว (เมื่อถูกเลือกเป็นคู่สัญญาหลัก) */
  const dropPartner = (r: RevisionDraft, id: string): RevisionDraft => ({
    ...r,
    phases: r.phases.map((p) => ({ ...p, lines: p.lines.map((l) => (l.sharedWith.includes(id) ? { ...l, sharedWith: l.sharedWith.filter((x) => x !== id) } : l)) })),
  });
  const onQuickCreated = (c: { id: string; companyName: string; regionId?: string | null }) => {
    setCustomers((cs) => [...cs.filter((x) => x.id !== c.id), { ...c, regionId: c.regionId ?? null }].sort((a, b) => a.companyName.localeCompare(b.companyName, "th")));
    if (quick?.target === "customer") {
      setHeader((h) => ({ ...h, customerId: c.id, regionId: h.regionId || c.regionId || "" }));
      setRev((r) => dropPartner(r, c.id));
    } else if (quick) {
      const { pi, li } = quick;
      setRev((r) => ({
        ...r,
        phases: r.phases.map((p, i) => (i !== pi ? p : { ...p, lines: p.lines.map((l, j) => (j !== li ? l : { ...l, sharedWith: [...l.sharedWith.filter((x) => x !== c.id), c.id] })) })),
      }));
    }
    setQuick(null);
  };

  const setPhase = (i: number, next: PhaseDraft) => setRev((r) => ({ ...r, phases: r.phases.map((p, j) => (j === i ? next : p)) }));

  // ───── สรุปสด ─────
  const phaseTotals = rev.phases.map((p) => computePhase(p.lines));
  // core รวมต่อเส้นทางในระยะเดียวกันเกินจำนวน core ของเส้นทาง — index ตรงกับรายการที่บันทึก (แถวที่ยังไม่มีประเภทใส่ค่าที่ถูกข้าม)
  const overflows = rev.phases.map((p) =>
    routeCoreOverflow(
      p.lines.map((l) =>
        l.serviceType
          ? {
              serviceType: l.serviceType,
              cableType: l.cableType || null,
              origin: l.origin,
              destination: l.destination.trim() || null,
              quantity: l.quantity,
              fiberSegmentId: l.fiberSegmentId || null,
              quantityUnit: UNIT_OF[l.serviceType],
            }
          : { serviceType: "SITE" as const, cableType: null, origin: "", destination: null, quantity: "", fiberSegmentId: null, quantityUnit: "CABINET" },
      ),
      options.segments as (SegmentLite & { totalCores: number })[],
    ),
  );
  const hasOverflow = overflows.some((o) => o.size > 0);
  const phaseErrors = (pi: number): Record<string, string> => {
    const o = overflows[pi];
    if (!o.size) return errors;
    return { ...errors, ...Object.fromEntries([...o].map(([i, m]) => [`phases.${pi}.lines.${i}.quantity`, m])) };
  };
  const previous = props.mode === "create" ? [] : props.previous;
  const revNo = props.mode === "revise" ? props.nextRevisionNo : props.mode === "edit" ? props.revisionNo : 0;
  const dated = rev.phases.map((p, i) => ({ s: parseDmyBE(p.effectiveStart), e: parseDmyBE(p.effectiveEnd), t: phaseTotals[i].total }));
  const total =
    dated.length && dated.every((d) => d.s && d.e)
      ? contractValueWith(previous, {
          revisionNo: revNo,
          phases: dated.map((d, i) => ({ phaseNo: i + 1, effectiveStart: d.s!, effectiveEnd: d.e!, monthlyTotal: d.t.toFixed(2) })),
        })
      : null;
  const guarantee = suggestedGuarantee(total);
  const errorCount = Object.keys(errors).length;

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <input
        type="hidden"
        name="payload"
        value={JSON.stringify(
          props.mode === "create"
            ? { header, revision: rev, attachments }
            : props.mode === "edit"
              ? { ...(showHeader ? { header } : {}), revision: rev, attachments, reason }
              : { revision: rev, attachments },
        )}
      />
      <FormMessage message={state.message ?? (errorCount ? `ข้อมูลยังไม่ครบหรือไม่ถูกต้อง ${errorCount} จุด — ตรวจช่องที่มีข้อความสีแดง` : undefined)} />

      {/* ซ้าย: ไฟล์สัญญาเปิดค้างไว้ขณะกรอก · ขวา: ฟอร์ม — จอแคบ ไฟล์อยู่บน ฟอร์มอยู่ล่าง
          แก้ไขข้อมูลไม่มีช่องอัปโหลด (ไฟล์จัดการที่หน้ารายละเอียดสัญญา) จึงเหลือคอลัมน์เดียว */}
      <div className={props.mode === "edit" ? "flex min-w-0 flex-col gap-5" : "grid items-start gap-5 xl:grid-cols-[minmax(0,9fr)_minmax(0,13fr)]"}>
        {props.mode !== "edit" && <PdfPane value={attachments} onChange={setAttachments} defaultKind={rev.revisionType === "ATTACHMENT_CHANGE" ? "LETTER" : "CONTRACT"} errors={errors} />}
        <div className="flex min-w-0 flex-col gap-5">
          {props.mode === "edit" && (
            <section aria-labelledby="e-title" className="rounded-card border border-brand-gold bg-brand-gold/10 px-5 py-4 sm:px-6">
              <h2 id="e-title" className="font-semibold text-primary">
                แก้ไขข้อมูลของ{revNo === 0 ? "ต้นฉบับ" : `ครั้งที่ ${revNo}`} — ไม่สร้างฉบับใหม่
              </h2>
              <p className="mb-3 text-sm text-ink-muted">ใช้เมื่อข้อมูลที่บันทึกไว้ไม่ตรงเอกสาร (กรอกผิด) · ถ้ามีเอกสารการเปลี่ยนแปลงจริง ให้ใช้ “เพิ่มเอกสารการเปลี่ยนแปลง” แทน</p>
              <Field id="editReason" label="เหตุผลที่แก้ไข" required hint="บันทึกในประวัติพร้อมค่าเดิมและค่าใหม่ทุกช่อง" error={errors.editReason}>
                <input {...fp("editReason", errors)} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} placeholder="เช่น กรอกอัตราผิด, วันที่สิ้นสุดผิด" className={field} />
              </Field>
            </section>
          )}
          {showHeader ? (
            <section aria-labelledby="h-title" className={cn(card, "px-5 py-5 sm:px-6")}>
              <h2 id="h-title" className="mb-4 text-lg font-semibold">
                ข้อมูลสัญญา
              </h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="contractNo" label="เลขที่สัญญา" required hint="เช่น บ.2/2569" error={errors.contractNo}>
                  <input {...fp("contractNo", errors)} value={header.contractNo} onChange={(e) => setHeader({ ...header, contractNo: e.target.value })} maxLength={30} className={field} />
                </Field>
                <Field id="customerId" label="คู่สัญญา" required error={errors.customerId}>
                  <CustomerCombobox
                    id="customerId"
                    customers={customers}
                    value={header.customerId}
                    onChange={(customerId) => {
                      // เติมเขตตามที่บันทึกไว้กับคู่สัญญาเฉพาะเมื่อยังไม่ได้เลือกเขต — ไม่ทับเขตที่ผู้ใช้เลือกเอง
                      const regionId = customers.find((c) => c.id === customerId)?.regionId;
                      setHeader({ ...header, customerId, regionId: header.regionId || regionId || "" });
                      // เลือกเป็นคู่สัญญาหลักแล้ว ต้องไม่เป็นคู่ใช้ร่วมของแถวใดด้วย
                      setRev((r) => dropPartner(r, customerId));
                    }}
                    onCreate={(name) => openQuick({ target: "customer" }, name)}
                    invalid={!!errors.customerId}
                    describedBy={errors.customerId ? "customerId-error" : undefined}
                  />
                </Field>
                <Field id="signedDate" label="วันที่ลงนาม" hint="วว/ดด/ปปปป (พ.ศ.)" error={errors.signedDate}>
                  <input
                    {...fp("signedDate", errors)}
                    value={rev.signedDate}
                    onChange={(e) => setRev({ ...rev, signedDate: e.target.value })}
                    placeholder="11/02/2569"
                    className={cn(field, "tabular-nums")}
                  />
                </Field>
                <Field id="regionId" label="เขต (กฟภ.)" error={errors.regionId}>
                  <select {...fp("regionId", errors)} value={header.regionId} onChange={(e) => setHeader({ ...header, regionId: e.target.value })} className={cn(field, "pr-8")}>
                    <option value="">— ตามช่วงสาย —</option>
                    {options.regions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} {r.office}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id="autoRenewYears" label="ต่ออายุอัตโนมัติ (ปี)" error={errors.autoRenewYears}>
                  <input
                    {...fp("autoRenewYears", errors)}
                    value={header.autoRenewYears}
                    onChange={(e) => setHeader({ ...header, autoRenewYears: e.target.value })}
                    inputMode="numeric"
                    className={cn(field, "tabular-nums")}
                  />
                </Field>
                <Field id="note" label="หมายเหตุ" error={errors.note} className="sm:col-span-2">
                  <textarea
                    {...fp("note", errors)}
                    value={header.note}
                    onChange={(e) => setHeader({ ...header, note: e.target.value })}
                    rows={2}
                    maxLength={1000}
                    className={cn(inputCls, "min-h-20 py-2.5")}
                  />
                </Field>
              </div>
            </section>
          ) : (
            <section aria-labelledby="r-title" className={cn(card, "px-5 py-5 sm:px-6")}>
              <h2 id="r-title" className="mb-1 text-lg font-semibold">
                {props.mode === "edit" ? (isOriginal ? "ข้อมูลต้นฉบับ" : `ข้อมูลเอกสารครั้งที่ ${revNo}`) : `การแก้ไขครั้งที่ ${revNo}`}
              </h2>
              <p className="mb-4 text-sm text-ink-muted">{props.mode === "edit" ? "แก้ตามเอกสารจริงของครั้งนี้" : "บันทึกเป็นครั้งใหม่ ข้อมูลครั้งก่อนยังอยู่ครบ · ครั้งใหม่มีผลแทนตั้งแต่วันเริ่มของระยะแรก"}</p>
              {!isOriginal && (
                <fieldset className="mb-4">
                  <legend className="mb-2 text-sm font-medium">
                    ประเภท<span className="text-danger"> *</span>
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(["AMENDMENT", "ATTACHMENT_CHANGE"] as RevisionType[]).map((t) => (
                      <label
                        key={t}
                        className={cn(
                          "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border px-3.5 py-2.5 text-sm has-focus-visible:ring-2 has-focus-visible:ring-ring",
                          rev.revisionType === t ? "border-brand-purple bg-brand-purple-soft font-medium text-primary" : "border-input hover:border-brand-purple/40",
                        )}
                      >
                        <input
                          type="radio"
                          name="revisionType"
                          value={t}
                          checked={rev.revisionType === t}
                          onChange={() => {
                            const kindFor = (x: RevisionType) => (x === "ATTACHMENT_CHANGE" ? "LETTER" : "CONTRACT");
                            // ไฟล์แรกยังเป็นค่าตั้งต้นเดิม (ผู้ใช้ยังไม่เลือกเอง) → เปลี่ยนตามประเภทการแก้ไขใหม่
                            if (attachments[0]?.kind === kindFor(rev.revisionType)) setAttachments([{ ...attachments[0], kind: kindFor(t) }, ...attachments.slice(1)]);
                            setRev({ ...rev, revisionType: t });
                          }}
                          className="accent-primary"
                        />
                        {REVISION_TYPE_LABEL[t]}
                      </label>
                    ))}
                  </div>
                  {errors.revisionType && <p className="mt-1.5 text-sm text-danger">{errors.revisionType}</p>}
                </fieldset>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field id="signedDate" label={rev.revisionType === "ATTACHMENT_CHANGE" ? "วันที่ยืนยัน" : "วันที่ลงนาม"} hint="วว/ดด/ปปปป (พ.ศ.)" error={errors.signedDate}>
                  <input
                    {...fp("signedDate", errors)}
                    value={rev.signedDate}
                    onChange={(e) => setRev({ ...rev, signedDate: e.target.value })}
                    placeholder="11/02/2569"
                    className={cn(field, "tabular-nums")}
                  />
                </Field>
                <Field id="documentRefs" label="เอกสารอ้างอิง" hint="เช่น เลขที่หนังสือขอ/ยืนยัน" error={errors.documentRefs}>
                  <input {...fp("documentRefs", errors)} value={rev.documentRefs} onChange={(e) => setRev({ ...rev, documentRefs: e.target.value })} maxLength={500} className={field} />
                </Field>
                <Field
                  id="note"
                  label={isOriginal ? "หมายเหตุของฉบับนี้" : "เหตุผล / รายละเอียดการแก้ไข"}
                  hint={isOriginal ? undefined : "บันทึกในประวัติการแก้ไขด้วย"}
                  error={errors.note}
                  className="sm:col-span-2"
                >
                  <textarea {...fp("note", errors)} value={rev.note} onChange={(e) => setRev({ ...rev, note: e.target.value })} rows={2} maxLength={1000} className={cn(inputCls, "min-h-20 py-2.5")} />
                </Field>
              </div>
            </section>
          )}

          {errors.phases && <p className="text-sm text-danger">{errors.phases}</p>}
          {rev.phases.map((p, pi) => (
            <section key={pi} aria-labelledby={`phase-${pi}-title`} className={cn(card, "overflow-hidden")}>
              <div className="flex flex-col gap-3 border-b border-divider px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3">
                  <h2 id={`phase-${pi}-title`} className="mr-auto text-lg font-semibold">
                    {rev.phases.length > 1 ? `ระยะที่ ${pi + 1}` : "ระยะเวลาสัญญา"}
                  </h2>
                  {rev.phases.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setRev({ ...rev, phases: rev.phases.filter((_, j) => j !== pi) })}
                      aria-label={`ลบระยะที่ ${pi + 1}`}
                      className="flex size-10 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-danger/5 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
                {/* ช่องวันที่อยู่ใต้หัวข้อ แบ่งครึ่งกัน */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field id={`phases.${pi}.effectiveStart`} label="มีผลตั้งแต่" required error={errors[`phases.${pi}.effectiveStart`]}>
                    <input
                      {...fp(`phases.${pi}.effectiveStart`, errors)}
                      value={p.effectiveStart}
                      onChange={(e) => setPhase(pi, { ...p, effectiveStart: e.target.value })}
                      placeholder="วว/ดด/ปปปป"
                      className={cn(smallInput, "tabular-nums")}
                    />
                  </Field>
                  <Field id={`phases.${pi}.effectiveEnd`} label="ถึง" required error={errors[`phases.${pi}.effectiveEnd`]}>
                    <input
                      {...fp(`phases.${pi}.effectiveEnd`, errors)}
                      value={p.effectiveEnd}
                      onChange={(e) => setPhase(pi, { ...p, effectiveEnd: e.target.value })}
                      placeholder="วว/ดด/ปปปป"
                      className={cn(smallInput, "tabular-nums")}
                    />
                  </Field>
                </div>
              </div>
              <div className="flex flex-col gap-3 px-5 py-4 sm:px-6">
                {errors[`phases.${pi}.lines`] && <p className="text-sm text-danger">{errors[`phases.${pi}.lines`]}</p>}
                {sectionsOf(p.lines).map((s, si) => (
                  <ServiceSection
                    key={s.type}
                    type={s.type}
                    no={si + 1}
                    lines={s.lines}
                    startIndex={s.start}
                    pathPrefix={`phases.${pi}.lines`}
                    errors={phaseErrors(pi)}
                    segments={options.segments}
                    ductRoutes={options.ductRoutes}
                    bandwidthRoutes={options.bandwidthRoutes}
                    points={options.points}
                    customers={customers}
                    mainCustomerId={mainCustomerId}
                    onCreatePartner={(k, name) => openQuick({ target: "partner", pi, li: s.start + k }, name)}
                    onChange={(next) => setPhase(pi, { ...p, lines: orderLinesBySection([...p.lines.slice(0, s.start), ...next, ...p.lines.slice(s.start + s.lines.length)]) })}
                    onRemove={() => setPhase(pi, { ...p, lines: p.lines.filter((l) => l.serviceType !== s.type) })}
                  />
                ))}
                {p.lines.length === 0 && <p className="text-sm text-ink-muted">เลือกหมวดบริการด้านล่างเพื่อเริ่มกรอกตามผนวกของสัญญา</p>}
                <div role="group" aria-label="เพิ่มหมวดบริการ" className="flex flex-wrap items-center gap-2">
                  {SERVICE_TYPES.filter((t) => !p.lines.some((l) => l.serviceType === t.value)).map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      onClick={() => {
                        const line = { ...emptyLine(t.value), cableType: t.value === "DARK_FIBER" ? ("ADSS" as const) : ("" as const) };
                        setPhase(pi, { ...p, lines: [...p.lines, line] });
                        requestAnimationFrame(() => document.getElementById(`phases.${pi}.lines.${p.lines.length}.origin`)?.focus());
                      }}
                      aria-label={`เพิ่มหมวด ${t.label}`}
                      className={cn(
                        "inline-flex min-h-10 items-center rounded-control border px-3 text-sm font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        SERVICE_TINT[t.value],
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 bg-primary/10 px-5 py-3 text-sm text-primary sm:px-6">
                <span className="font-semibold">รวมค่าบริการทั้งสิ้น</span>
                <span className="ml-auto whitespace-nowrap tabular-nums">
                  <span className="text-base font-semibold text-primary">{formatBaht(phaseTotals[pi].total)}</span>
                  <span className="text-primary/70"> บาท/เดือน</span>
                </span>
              </p>
            </section>
          ))}
          <button
            type="button"
            onClick={() => {
              // ระยะใหม่เริ่มวันถัดจากระยะสุดท้าย และตั้งต้นรายการเหมือนระยะก่อน (แก้เพิ่ม/ลดได้)
              const last = rev.phases.at(-1);
              const end = last && parseDmyBE(last.effectiveEnd);
              const next = end ? new Date(Date.parse(`${end}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) : null;
              const [y, m, d] = next ? next.split("-") : [];
              setRev({
                ...rev,
                phases: [...rev.phases, { effectiveStart: next ? `${d}/${m}/${Number(y) + 543}` : "", effectiveEnd: "", lines: last ? last.lines.map((l) => ({ ...l })) : [] }],
              });
            }}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "self-start")}
          >
            <Plus aria-hidden="true" /> เพิ่มระยะ
          </button>

          {/* สรุปยอด — อยู่ใต้ระยะ (ไม่ติดขอบบน เพราะคอลัมน์ซ้ายเป็นไฟล์) */}
          <aside aria-labelledby="sum-title" className={cn(card, "flex flex-col gap-4 px-5 py-5 sm:px-6")}>
            <h2 id="sum-title" className="text-lg font-semibold">
              สรุปยอด
            </h2>
            <ul className="flex flex-col gap-1.5 text-sm">
              {rev.phases.map((p, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span className="text-ink-muted">{rev.phases.length > 1 ? `ระยะที่ ${i + 1}` : "ค่าบริการ"}</span>
                  <span className="whitespace-nowrap tabular-nums">
                    {formatBaht(phaseTotals[i].total)} <span className="text-ink-muted">บาท/เดือน</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="border-t border-divider pt-3">
              <p className="text-sm text-ink-muted">มูลค่าทั้งสัญญา{revNo > 0 ? " (รวมช่วงก่อนหน้า)" : ""}</p>
              <p className="text-2xl font-semibold text-primary tabular-nums">
                {total ? formatBaht(total) : "—"} <span className="text-sm font-normal text-ink-muted">บาท</span>
              </p>
              {!total && <p className="text-xs text-ink-muted">ระบุวันเริ่ม–สิ้นสุดของทุกระยะเพื่อคำนวณ</p>}
            </div>
            {showHeader && (
              <Field id="guaranteeType" label="ประเภทหลักประกัน" error={errors.guaranteeType}>
                <select
                  {...fp("guaranteeType", errors)}
                  value={header.guaranteeType}
                  onChange={(e) => setHeader({ ...header, guaranteeType: e.target.value as ContractHeaderDraft["guaranteeType"] })}
                  className={cn(field, "pr-8")}
                >
                  <option value="">— ไม่ระบุ —</option>
                  {Object.entries(GUARANTEE_TYPE_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            <Field id="guaranteeAmount" label="หลักประกัน (บาท)" hint={guarantee ? `ว่าง = 10% ของมูลค่า ${formatBaht(guarantee)} บาท` : "ว่าง = 10% ของมูลค่าทั้งสัญญา"} error={errors.guaranteeAmount}>
              <input
                {...fp("guaranteeAmount", errors)}
                value={rev.guaranteeAmount}
                onChange={(e) => setRev({ ...rev, guaranteeAmount: e.target.value })}
                inputMode="decimal"
                placeholder={guarantee ? formatBaht(guarantee) : ""}
                className={cn(field, "tabular-nums")}
              />
            </Field>
            <p className="text-xs text-ink-muted">ยอดไม่รวม VAT · ระบบคำนวณซ้ำตอนบันทึก</p>
            <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-4">
              <CancelButton href={cancelHref} isDirty={isDirty} />
              {hasOverflow && (
                <p id="overflow-hint" className="basis-full text-right text-sm text-danger">
                  แก้จำนวน core ที่เกินก่อนบันทึก
                </p>
              )}
              <button type="submit" disabled={pending || hasOverflow} aria-describedby={hasOverflow ? "overflow-hint" : undefined} className={buttonVariants({ size: "lg" })}>
                {pending ? "กำลังบันทึก…" : submitLabel}
              </button>
            </div>
          </aside>
        </div>
      </div>
      <QuickCustomerSheet open={!!quick} initialName={quickName} customers={customers} locations={options.locations} onClose={() => setQuick(null)} onCreated={onQuickCreated} />
    </form>
  );
}
