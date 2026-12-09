"use client";

import { PanelLeftOpen, Plus, Trash2 } from "lucide-react";
import { useActionState, useRef, useState } from "react";
import type { ContractFormState } from "@/app/(app)/contracts/actions";
import { CancelButton } from "@/components/customers/cancel-button";
import { Field, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import type { RevisionType, ServiceType } from "@/generated/prisma/enums";
import { formatBaht, type RevisionInput } from "@/lib/billing";
import { REVISION_TYPE_LABEL, SERVICE_TYPES } from "@/lib/contracts/labels";
import type { ContractFormOptions } from "@/lib/contracts/load-form";
import { bandwidthRouteKey, findBandwidthRoute } from "@/lib/bandwidth/route-key";
import { findDuctRoute } from "@/lib/ducts/compute";
import { diffRevision } from "@/lib/contracts/edit-diff";
import { findSegment, newRoutesOf, normNode, routeCoreOverflow, type NewRoute, type SegmentLite } from "@/lib/contracts/routes";
import {
  computePhase,
  contractValueWith,
  emptyGuarantee,
  emptyLine,
  emptyPhase,
  formatContractNoInput,
  formatDmyInput,
  FIBER_TYPES,
  NEEDS_KM,
  orderLinesBySection,
  parseDmyBE,
  parseHeader,
  parseRevision,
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
import { ChangeSummaryDialog, type SummaryFact } from "./change-summary-dialog";
import { NewRouteDialog } from "./new-route-dialog";
import { QuickCustomerSheet } from "./quick-customer-sheet";
import { QuickSiteSheet } from "./quick-site-sheet";
import { fp, smallInput } from "./bits";
import { PdfPane } from "./pdf-pane";
import { GuaranteeEditor } from "./guarantee-editor";
import { ServiceSection } from "./service-section";

const card = "rounded-card border border-border bg-card shadow-card";
const field = cn(inputCls, "h-11");

type Props = {
  options: ContractFormOptions;
  cancelHref: string;
  submitLabel: string;
  action: (prev: ContractFormState, fd: FormData) => Promise<ContractFormState>;
} & (
  /** initialPhases/quotationId: สร้างจากใบเสนอ (/contracts/new?quotation=) — บันทึกแล้วผูกใบเสนอกับสัญญา */
  | { mode: "create"; initialHeader?: Partial<ContractHeaderDraft>; initialPhases?: PhaseDraft[]; quotationId?: string }
  | {
      mode: "revise";
      nextRevisionNo: number;
      previous: RevisionInput[];
      initialPhases: PhaseDraft[];
      customerId: string;
    }
  /** แก้ไขข้อมูลที่กรอกผิดของฉบับเดิม — ไม่แตะหัวสัญญา (แก้หัวสัญญาที่แผง "แก้ไข" ในหน้ารายละเอียด) */
  | {
      mode: "edit";
      revisionNo: number;
      previous: RevisionInput[];
      initialRevision: RevisionDraft;
      customerId: string;
    }
);

/** ระยะเวลาชำระไม่แสดงในฟอร์ม — ใช้ค่าตั้งต้น 45 วันเสมอ (REQUIREMENTS §5) */
const EMPTY_HEADER: ContractHeaderDraft = {
  contractNo: "",
  customerId: "",
  guaranteeType: "E_LG",
  regionIds: [],
  autoRenewYears: "3",
  paymentDays: "45",
  note: "",
};

/** แบ่งรายการของระยะ (เรียงเป็นหมวดแล้ว) เป็นหมวด พร้อม index เริ่มต้นของหมวดในรายการทั้งระยะ */
export function sectionsOf(lines: LineDraft[]) {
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
      ? {
          ...props.initialRevision,
          phases: props.initialRevision.phases.map((p) => ({
            ...p,
            lines: orderLinesBySection(p.lines.filter((l) => l.serviceType)),
          })),
        }
      : {
          revisionType: props.mode === "create" ? "ORIGINAL" : "AMENDMENT",
          signedDate: "",
          documentRefs: "",
          note: "",
          guaranteeAmount: "",
          // ค่าตั้งต้น 1 รายการ (e-LG) — ผู้ใช้ลบหรือเพิ่มเองได้
          guarantees: [{ ...emptyGuarantee(), type: "E_LG" }],
          // รายการเรียงเป็นหมวดตามประเภทบริการเสมอ — ลำดับที่แสดง = ลำดับที่บันทึก = index ของ error จาก server
          // ระยะใหม่เริ่มไม่มีรายการ (ผู้ใช้เลือกหมวดเอง) — รายการที่ยังไม่มีประเภทไม่มีที่แสดงในหน้านี้จึงไม่ตั้งต้นไว้
          phases: ("initialPhases" in props && props.initialPhases?.length ? props.initialPhases : [emptyPhase()]).map((p) => ({
            ...p,
            lines: orderLinesBySection(p.lines.filter((l) => l.serviceType)),
          })),
        },
  );
  // รายชื่อบริษัทอยู่ใน state เพื่อให้บริษัทที่เพิ่งเพิ่มจากฟอร์มนี้ขึ้นในทั้งสองช่องเลือกทันที (ไม่ reload ฟอร์ม)
  const [customers, setCustomers] = useState(options.customers);
  const [quick, setQuick] = useState<{ target: "customer" } | { target: "partner"; pi: number; li: number } | null>(null);
  const [quickName, setQuickName] = useState("");
  const openQuick = (q: NonNullable<typeof quick>, name: string) => {
    setQuickName(name);
    setQuick(q);
  };
  // ชื่อสถานที่ที่เลือกได้ — สถานที่ที่เพิ่งเพิ่มจากฟอร์มนี้ขึ้นทันทีโดยไม่ reload
  const [points, setPoints] = useState(options.points);
  const [siteNames, setSiteNames] = useState(options.siteNames);
  const [quickSite, setQuickSite] = useState<{
    pi: number;
    li: number;
    end: "origin" | "destination";
    name: string;
  } | null>(null);
  const onSiteCreated = (name: string) => {
    if (!quickSite) return;
    const { pi, li, end } = quickSite;
    const addName = (ps: string[]) => [...ps.filter((p) => normNode(p) !== normNode(name)), name].sort((a, b) => a.localeCompare(b, "th"));
    setPoints(addName);
    setSiteNames(addName);
    setRev((r) => ({
      ...r,
      phases: r.phases.map((p, i) =>
        i !== pi
          ? p
          : {
              ...p,
              lines: p.lines.map((l, j) => (j !== li ? l : { ...l, [end]: name, fiberSegmentId: "", conduitRouteId: "", bandwidthRouteId: "" })),
            },
      ),
    }));
    setQuickSite(null);
  };
  const [confirmNew, setConfirmNew] = useState(false);
  const [confirmSummary, setConfirmSummary] = useState(false);
  // ค่าในฟอร์มตอนเปิดหน้า — ใช้เทียบสรุปก่อนบันทึก (create = เทียบกับฉบับว่าง)
  const [initialRev] = useState(rev);
  const formRef = useRef<HTMLFormElement>(null);
  const [attachments, setAttachments] = useState<AttachmentDraft[]>([]);
  // ซ่อนแผงไฟล์เพื่อให้ฟอร์มกว้างขึ้น — ไฟล์ที่แนบไว้ไม่หาย
  const [filesOpen, setFilesOpen] = useState(true);
  const initial = useRef(JSON.stringify({ header, rev, attachments, reason }));
  const isDirty = () => JSON.stringify({ header, rev, attachments, reason }) !== initial.current;

  // บริษัทหลักของสัญญา — ไม่ให้เป็นคู่ใช้ร่วมของแถวใด
  const mainCustomerId = props.mode === "create" || showHeader ? header.customerId : props.customerId;
  /** เอาบริษัทออกจากคู่ใช้ร่วมของทุกแถว (เมื่อถูกเลือกเป็นบริษัทหลัก) */
  const dropPartner = (r: RevisionDraft, id: string): RevisionDraft => ({
    ...r,
    phases: r.phases.map((p) => ({
      ...p,
      lines: p.lines.map((l) => (l.sharedWith.includes(id) ? { ...l, sharedWith: l.sharedWith.filter((x) => x !== id) } : l)),
    })),
  });
  const onQuickCreated = (c: { id: string; companyName: string; regionIds?: string[] }) => {
    setCustomers((cs) => [...cs.filter((x) => x.id !== c.id), { ...c, regionIds: c.regionIds ?? [] }].sort((a, b) => a.companyName.localeCompare(b.companyName, "th")));
    if (quick?.target === "customer") {
      setHeader((h) => ({ ...h, customerId: c.id }));
      setRev((r) => dropPartner(r, c.id));
    } else if (quick) {
      const { pi, li } = quick;
      setRev((r) => ({
        ...r,
        phases: r.phases.map((p, i) =>
          i !== pi
            ? p
            : {
                ...p,
                lines: p.lines.map((l, j) =>
                  j !== li
                    ? l
                    : {
                        ...l,
                        sharedWith: [...l.sharedWith.filter((x) => x !== c.id), c.id],
                      },
                ),
              },
        ),
      }));
    }
    setQuick(null);
  };

  const setPhase = (i: number, next: PhaseDraft) =>
    setRev((r) => ({
      ...r,
      phases: r.phases.map((p, j) => (j === i ? next : p)),
    }));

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
          : {
              serviceType: "SITE" as const,
              cableType: null,
              origin: "",
              destination: null,
              quantity: "",
              fiberSegmentId: null,
              quantityUnit: "CABINET",
            },
      ),
      options.segments as (SegmentLite & { totalCores: number })[],
    ),
  );
  const hasOverflow = overflows.some((o) => o.size > 0);
  // ช่วงสายที่ต้น/ปลายไม่อยู่ในทะเบียนสถานที่ต้องเพิ่มสถานที่ก่อน · เส้นทางใหม่ (ไม่ซ้ำ ไม่สนทิศทาง) ที่จะถูกสร้างตอนบันทึก
  const known = new Set(points.map(normNode));
  const knownSite = new Set(siteNames.map(normNode));
  const allLines = rev.phases.flatMap((p) => p.lines).filter((l) => l.serviceType);
  const fiberLines = allLines.filter((l) => FIBER_TYPES.includes(l.serviceType as ServiceType));
  // หมวดสถานที่ต้องเป็นสถานที่ในทะเบียนสถานที่; หมวดอื่นต้อง/ปลายต้องเป็นจุดที่มีในระบบ
  const hasUnknownSite = allLines.some((l) => {
    const isSite = l.serviceType === "SITE";
    return (isSite ? [l.origin] : [l.origin, l.destination]).some((v) => v.trim() && !(isSite ? knownSite : known).has(normNode(v)));
  });
  // ช่องที่มี * (ตรวจด้วยกฎเดียวกับ server) — ครบแล้วจึงกดบันทึกได้
  const revCheck = parseRevision(rev);
  const headerCheck = props.mode === "create" ? parseHeader(header) : null;
  const requiredMissing = !!headerCheck && !headerCheck.ok ? true : !revCheck.ok || (props.mode === "edit" && !reason.trim());
  // แถวที่จะสร้างเส้นทาง/จุดใหม่ในฐานข้อมูลของหน้านั้นตอนบันทึก (Fiber optic / ท่อร้อยสาย / Bandwidth)
  const isNewLine = (l: LineDraft) => {
    const t = l.serviceType as ServiceType;
    const dest = l.destination.trim() || null;
    if (!l.origin.trim()) return false;
    if (FIBER_TYPES.includes(t)) return !l.fiberSegmentId && !!dest && !findSegment(options.segments as SegmentLite[], t, l.cableType || null, l.origin, dest);
    if (t === "CONDUIT") return !l.conduitRouteId && !findDuctRoute(options.ductRoutes, l.origin, dest);
    if (t === "BANDWIDTH") return !l.bandwidthRouteId && !findBandwidthRoute(options.bandwidthRoutes, l.origin, dest);
    return false;
  };
  // เส้นทางใหม่ต้องกรอกจำนวน (และ km ถ้าหมวดนั้นต้องมี) ให้ครบก่อนถึงจะบันทึกได้
  const incompleteNew = allLines.some((l) => isNewLine(l) && (!l.quantity.trim() || (NEEDS_KM.includes(l.serviceType as ServiceType) && !l.distanceKm.trim())));
  const newFiber: NewRoute[] = newRoutesOf(
    fiberLines.map((l) => ({
      serviceType: l.serviceType as ServiceType,
      cableType: l.cableType || null,
      origin: l.origin,
      destination: l.destination,
      fiberSegmentId: l.fiberSegmentId || null,
      distanceKm: l.distanceKm,
    })),
    options.segments as SegmentLite[],
  ).map((r) => ({ ...r, registry: "FIBER" as const }));
  const newOther = new Map<string, NewRoute>();
  for (const l of allLines) {
    const registry = l.serviceType === "CONDUIT" ? "CONDUIT" : l.serviceType === "BANDWIDTH" ? "BANDWIDTH" : null;
    if (registry && isNewLine(l)) newOther.set(`${registry}|${bandwidthRouteKey(l.origin, l.destination.trim() || null)}`, { origin: l.origin.trim(), destination: l.destination.trim(), cableType: null, registry, distanceKm: l.distanceKm.trim() || null });
  }
  const newRoutes = [...newFiber, ...newOther.values()];
  const phaseErrors = (pi: number): Record<string, string> => {
    const o = overflows[pi];
    if (!o.size) return errors;
    return {
      ...errors,
      ...Object.fromEntries([...o].map(([i, m]) => [`phases.${pi}.lines.${i}.quantity`, m])),
    };
  };
  const previous = props.mode === "create" ? [] : props.previous;
  const revNo = props.mode === "revise" ? props.nextRevisionNo : props.mode === "edit" ? props.revisionNo : 0;
  const dated = rev.phases.map((p, i) => ({
    s: parseDmyBE(p.effectiveStart),
    e: parseDmyBE(p.effectiveEnd),
    t: phaseTotals[i].total,
  }));
  const total =
    dated.length && dated.every((d) => d.s && d.e)
      ? contractValueWith(previous, {
          revisionNo: revNo,
          phases: dated.map((d, i) => ({
            phaseNo: i + 1,
            effectiveStart: d.s!,
            effectiveEnd: d.e!,
            monthlyTotal: d.t.toFixed(2),
          })),
        })
      : null;
  const guarantee = suggestedGuarantee(total);
  const errorCount = Object.keys(errors).length;

  /** สรุปก่อนบันทึก (modal ยืนยัน) — สร้างใหม่: เทียบกับฉบับว่าง · เพิ่มเอกสาร/แก้ไข: เทียบกับค่าตอนเปิดหน้า */
  const summary = () => {
    const names = (id: string) => customers.find((c) => c.id === id)?.companyName ?? id;
    const baseline: RevisionDraft = props.mode === "create" ? { ...rev, signedDate: "", note: "", guaranteeAmount: "", guarantees: [], phases: [] } : initialRev;
    const items = diffRevision(baseline, rev, { names, newFiles: attachments.length });
    const monthly = rev.phases.map((_, i) => `ระยะที่ ${i + 1}: ${formatBaht(phaseTotals[i].total)} บาท/เดือน`).join("\n");
    const value: SummaryFact = { label: "มูลค่าสัญญา", value: total ? `${formatBaht(total)} บาท` : "" };
    if (props.mode === "create") {
      const customer = customers.find((c) => c.id === header.customerId);
      const regions = options.regions.filter((r) => customer?.regionIds?.includes(r.id));
      return {
        title: "ยืนยันสร้างสัญญาใหม่",
        subtitle: `เลขที่ ${header.contractNo.trim() || "—"} · ${customer?.companyName ?? "—"}`,
        facts: [
          { label: "เลขที่สัญญา", value: header.contractNo.trim() },
          { label: "บริษัท", value: customer?.companyName ?? "" },
          { label: "เขต", value: regions.map((r) => `${r.code} ${r.office}`).join(", ") },
          { label: "ต่ออายุอัตโนมัติ", value: header.autoRenewYears.trim() ? `${header.autoRenewYears.trim()} ปี` : "" },
          { label: "ค่าบริการ", value: monthly },
          value,
        ],
        items: [],
        itemsHeading: "",
        emptyNote: "",
      };
    }
    if (props.mode === "revise") {
      return {
        title: "ยืนยันเพิ่มเอกสารการเปลี่ยนแปลง",
        subtitle: `ครั้งที่ ${revNo} · ${REVISION_TYPE_LABEL[rev.revisionType]} — ข้อมูลครั้งก่อนยังอยู่ครบ`,
        facts: [{ label: "ค่าบริการ", value: monthly }, value],
        items,
        itemsHeading: "สิ่งที่เปลี่ยนจากครั้งก่อน",
        emptyNote: "ไม่พบการเปลี่ยนแปลงจากครั้งก่อน — ตรวจสอบก่อนยืนยัน หรือกลับไปแก้ไขต่อ",
      };
    }
    return {
      title: "ยืนยันการแก้ไขข้อมูล",
      subtitle: `${isOriginal ? "ข้อมูลต้นฉบับ" : `ข้อมูลเอกสารครั้งที่ ${revNo}`} — ตรวจสอบก่อนยืนยัน ระบบบันทึกค่าเดิมและค่าใหม่ลงประวัติ`,
      facts: [{ label: "เหตุผลที่แก้ไข", value: reason }, { label: "ค่าบริการ", value: monthly }, value],
      items,
      itemsHeading: "รายการที่เปลี่ยน",
      emptyNote: "ไม่มีช่องใดเปลี่ยนจากข้อมูลเดิม — ยืนยันเพื่อบันทึกเหตุผลที่แก้ไขอย่างเดียว หรือกลับไปแก้ไขต่อ",
    };
  };

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-5">
      <input
        type="hidden"
        name="payload"
        value={JSON.stringify(
          props.mode === "create"
            ? {
                header: {
                  ...header,
                  // ประเภทหลักประกันตามรายการที่กรอกจริง (ไม่กรอก = ว่าง ไม่ติดค่าตั้งต้น)
                  guaranteeType: rev.guarantees?.find((g) => g.amount.trim())?.type ?? "",
                },
                revision: rev,
                attachments,
                quotationId: props.quotationId,
              }
            : props.mode === "edit"
              ? {
                  ...(showHeader ? { header } : {}),
                  revision: rev,
                  attachments,
                  reason,
                }
              : { revision: rev, attachments },
        )}
      />
      <FormMessage message={state.message ?? (errorCount ? `ข้อมูลยังไม่ครบหรือไม่ถูกต้อง ${errorCount} จุด — ตรวจช่องที่มีข้อความสีแดง` : undefined)} />

      {/* ซ้าย: ไฟล์สัญญาเปิดค้างไว้ขณะกรอก · ขวา: ฟอร์ม — จอแคบ ไฟล์อยู่บน ฟอร์มอยู่ล่าง
          แก้ไขข้อมูลไม่มีช่องอัปโหลด (ไฟล์จัดการที่หน้ารายละเอียดสัญญา) จึงเหลือคอลัมน์เดียว */}
      <div className={props.mode === "edit" ? "flex min-w-0 flex-col gap-5" : cn("grid items-start gap-5", filesOpen && "xl:grid-cols-[minmax(0,9fr)_minmax(0,13fr)]")}>
        {props.mode !== "edit" &&
          (filesOpen ? (
            <PdfPane
              value={attachments}
              onChange={setAttachments}
              defaultKind={rev.revisionType === "ATTACHMENT_CHANGE" ? "LETTER" : "CONTRACT"}
              errors={errors}
              onHide={() => setFilesOpen(false)}
            />
          ) : (
            <button
              type="button"
              onClick={() => setFilesOpen(true)}
              aria-label={`แสดงไฟล์แนบ${attachments.length ? ` (${attachments.length})` : ""}`}
              title="แสดงไฟล์แนบ"
              className="flex w-fit items-center gap-2 rounded-control border border-border bg-card px-3 py-2 text-sm font-medium text-ink shadow-card outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PanelLeftOpen className="size-4 shrink-0 text-ink-muted" aria-hidden="true" />
              <span className="tabular-nums">ไฟล์แนบ{attachments.length ? ` (${attachments.length})` : ""}</span>
            </button>
          ))}
        <div className="flex min-w-0 flex-col gap-5">
          {props.mode === "edit" && (
            <section aria-labelledby="e-title" className="rounded-card border border-brand-gold bg-brand-gold/10 px-5 py-4 sm:px-6">
              <h2 id="e-title" className="font-semibold text-primary">
                แก้ไขข้อมูลของ{revNo === 0 ? "ต้นฉบับ" : `ครั้งที่ ${revNo}`} — ไม่สร้างฉบับใหม่
              </h2>
              <p className="mb-3 text-sm text-ink-muted">ใช้เมื่อข้อมูลที่บันทึกไว้ไม่ตรงเอกสาร (กรอกผิด) · ถ้ามีเอกสารการเปลี่ยนแปลงจริง ให้ใช้ “เพิ่มเอกสารการเปลี่ยนแปลง” แทน</p>
              <Field id="editReason" label="เหตุผลที่แก้ไข" required hint="บันทึกในประวัติพร้อมค่าเดิมและค่าใหม่ทุกช่อง" error={errors.editReason}>
                <input
                  {...fp("editReason", errors)}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                  placeholder="เช่น กรอกอัตราผิด, วันที่สิ้นสุดผิด"
                  className={field}
                />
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
                  <input
                    {...fp("contractNo", errors)}
                    value={header.contractNo}
                    onChange={(e) =>
                      setHeader({
                        ...header,
                        contractNo: formatContractNoInput(e.target.value),
                      })
                    }
                    maxLength={30}
                    className={field}
                  />
                </Field>
                <Field id="customerId" label="บริษัท" required error={errors.customerId}>
                  <CustomerCombobox
                    id="customerId"
                    customers={customers}
                    value={header.customerId}
                    onChange={(customerId) => {
                      setHeader({ ...header, customerId });
                      // เลือกเป็นบริษัทหลักแล้ว ต้องไม่เป็นคู่ใช้ร่วมของแถวใดด้วย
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
                    onChange={(e) =>
                      setRev({
                        ...rev,
                        signedDate: formatDmyInput(e.target.value),
                      })
                    }
                    placeholder="11/02/2569"
                    className={cn(field, "tabular-nums")}
                  />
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
                    onChange={(e) =>
                      setRev({
                        ...rev,
                        signedDate: formatDmyInput(e.target.value),
                      })
                    }
                    placeholder="11/02/2569"
                    className={cn(field, "tabular-nums")}
                  />
                </Field>
                <Field
                  id="note"
                  label={isOriginal ? "หมายเหตุของฉบับนี้" : "เหตุผล / รายละเอียดการแก้ไข"}
                  hint={isOriginal ? undefined : "บันทึกในประวัติการแก้ไขด้วย"}
                  error={errors.note}
                  className="sm:col-span-2"
                >
                  <textarea
                    {...fp("note", errors)}
                    value={rev.note}
                    onChange={(e) => setRev({ ...rev, note: e.target.value })}
                    rows={2}
                    maxLength={1000}
                    className={cn(inputCls, "min-h-20 py-2.5")}
                  />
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
                      onClick={() =>
                        setRev({
                          ...rev,
                          phases: rev.phases.filter((_, j) => j !== pi),
                        })
                      }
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
                      onChange={(e) =>
                        setPhase(pi, {
                          ...p,
                          effectiveStart: formatDmyInput(e.target.value),
                        })
                      }
                      placeholder="วว/ดด/ปปปป"
                      className={cn(smallInput, "tabular-nums")}
                    />
                  </Field>
                  <Field id={`phases.${pi}.effectiveEnd`} label="ถึง" required error={errors[`phases.${pi}.effectiveEnd`]}>
                    <input
                      {...fp(`phases.${pi}.effectiveEnd`, errors)}
                      value={p.effectiveEnd}
                      onChange={(e) =>
                        setPhase(pi, {
                          ...p,
                          effectiveEnd: formatDmyInput(e.target.value),
                        })
                      }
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
                    points={points}
                    siteNames={siteNames}
                    customers={customers}
                    mainCustomerId={mainCustomerId}
                    onCreatePartner={(k, name) => openQuick({ target: "partner", pi, li: s.start + k }, name)}
                    onCreateSite={(k, end, name) => setQuickSite({ pi, li: s.start + k, end, name })}
                    onChange={(next) =>
                      setPhase(pi, {
                        ...p,
                        lines: orderLinesBySection([...p.lines.slice(0, s.start), ...next, ...p.lines.slice(s.start + s.lines.length)]),
                      })
                    }
                    onRemove={() =>
                      setPhase(pi, {
                        ...p,
                        lines: p.lines.filter((l) => l.serviceType !== s.type),
                      })
                    }
                  />
                ))}
                {p.lines.length === 0 && <p className="text-sm text-ink-muted">เลือกหมวดบริการด้านล่างเพื่อเริ่มกรอกตามผนวกของสัญญา</p>}
                <div role="group" aria-label="เพิ่มหมวดบริการ" className="flex flex-wrap items-center gap-2">
                  {SERVICE_TYPES.filter((t) => !p.lines.some((l) => l.serviceType === t.value)).map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      // ปิดชั่วคราว — หมวด Wavelength ยังไม่เปิดให้เพิ่มในฟอร์มนี้
                      disabled={t.value === "WAVELENGTH"}
                      onClick={() => {
                        const line = {
                          ...emptyLine(t.value),
                          cableType: t.value === "DARK_FIBER" ? ("ADSS" as const) : ("" as const),
                        };
                        setPhase(pi, { ...p, lines: [...p.lines, line] });
                        requestAnimationFrame(() => document.getElementById(`phases.${pi}.lines.${p.lines.length}.origin`)?.focus());
                      }}
                      aria-label={`เพิ่มหมวด ${t.label}`}
                      className={cn(
                        "inline-flex min-h-10 items-center rounded-control border px-3 text-sm font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        SERVICE_TINT[t.value],
                        t.value === "WAVELENGTH" && "cursor-not-allowed opacity-50",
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
                phases: [
                  ...rev.phases,
                  {
                    effectiveStart: next ? `${d}/${m}/${Number(y) + 543}` : "",
                    effectiveEnd: "",
                    lines: last ? last.lines.map((l) => ({ ...l })) : [],
                  },
                ],
              });
            }}
            className={cn(buttonVariants({ variant: "outline", size: "lg" }), "self-start")}
          >
            <Plus aria-hidden="true" /> เพิ่มระยะ
          </button>

          <GuaranteeEditor
            items={rev.guarantees ?? []}
            onChange={(guarantees) => setRev({ ...rev, guarantees })}
            errors={errors}
            suggested={guarantee ? formatBaht(guarantee) : null}
            contractValue={total ? formatBaht(total) : null}
          />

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
            {!rev.guarantees?.length && (
              <Field
                id="guaranteeAmount"
                label="หลักประกัน (บาท)"
                hint={guarantee ? `ว่าง = 10% ของมูลค่า ${formatBaht(guarantee)} บาท` : "ว่าง = 10% ของมูลค่าทั้งสัญญา"}
                error={errors.guaranteeAmount}
              >
                <input
                  {...fp("guaranteeAmount", errors)}
                  value={rev.guaranteeAmount}
                  onChange={(e) => setRev({ ...rev, guaranteeAmount: e.target.value })}
                  inputMode="decimal"
                  placeholder={guarantee ? formatBaht(guarantee) : ""}
                  className={cn(field, "tabular-nums")}
                />
              </Field>
            )}
            <p className="text-xs text-ink-muted">ยอดไม่รวม VAT · ระบบคำนวณซ้ำตอนบันทึก</p>
            <div className="flex flex-col items-end gap-3 border-t border-divider pt-4">
              <div className="flex flex-col items-end gap-1 text-right">
                {hasOverflow && (
                  <p id="overflow-hint" className="basis-full text-right text-sm text-danger">
                    แก้จำนวน core ที่เกินก่อนบันทึก
                  </p>
                )}
                {incompleteNew && (
                  <p id="route-fill-hint" className="basis-full text-right text-sm text-danger">
                    กรอกข้อมูลของเส้นทางใหม่ให้ครบก่อนบันทึก
                  </p>
                )}
                {hasUnknownSite && (
                  <p id="site-hint" className="basis-full text-right text-sm text-danger">
                    เลือกต้นทาง/ปลายทางจากสถานที่ในรายการ หรือเพิ่มสถานที่ใหม่ก่อนบันทึก
                  </p>
                )}
              </div>
              {/* ยกเลิก กับ บันทึก อยู่แถวเดียวกัน */}
              <div className="flex flex-wrap justify-end gap-2">
                <CancelButton href={cancelHref} isDirty={isDirty} />
                {/* กดแล้วสรุปให้ยืนยันก่อนเสมอ (สร้างใหม่ / เพิ่มเอกสาร / แก้ไข); มีเส้นทางใหม่ → สรุปเส้นทางใหม่ต่อ — ไม่ส่งฟอร์มจนกว่าจะกด "ยืนยัน" */}
                <button
                  type="button"
                  onClick={() => setConfirmSummary(true)}
                  disabled={pending || hasOverflow || hasUnknownSite || incompleteNew || requiredMissing}
                  aria-describedby={
                    cn(hasOverflow && "overflow-hint", hasUnknownSite && "site-hint", incompleteNew && "route-fill-hint") || undefined
                  }
                  className={buttonVariants({ size: "lg" })}
                >
                  {pending ? "กำลังบันทึก…" : submitLabel}
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
      <ChangeSummaryDialog
        open={confirmSummary}
        tone={props.mode === "create" ? "pink" : "purple"}
        {...(confirmSummary ? summary() : { title: "", subtitle: "", facts: [], items: [], itemsHeading: "", emptyNote: "" })}
        onClose={() => setConfirmSummary(false)}
        onConfirm={() => {
          setConfirmSummary(false);
          if (newRoutes.length) setConfirmNew(true);
          else formRef.current?.requestSubmit();
        }}
      />
      <NewRouteDialog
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
