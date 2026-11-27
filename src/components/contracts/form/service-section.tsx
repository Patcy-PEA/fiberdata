"use client";

import { Trash2, Users } from "lucide-react";
import { Fragment, useState, type KeyboardEvent } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ServiceType } from "@/generated/prisma/enums";
import { formatBaht } from "@/lib/billing";
import { SERVICE_TYPE_LABEL } from "@/lib/contracts/labels";
import type { SegmentOption } from "@/lib/contracts/load-form";
import { findSegment, pairedEnds, type SegmentLite } from "@/lib/contracts/routes";
import { findBandwidthRoute, type RouteLite as BandwidthRouteLite } from "@/lib/bandwidth/route-key";
import { findDuctRoute, subductCapacity, type RouteLite } from "@/lib/ducts/compute";
import { computeLine, computePhase, emptyLine, FIBER_TYPES, parseNum, UNIT_OF, type LineDraft } from "@/lib/contracts/validate";
import { cn } from "@/lib/utils";
import { SERVICE_DOT } from "../badges";
import { fp, smallInput } from "./bits";
import { PartnerPicker } from "./partner-picker";
import { PointInput } from "./point-input";
import type { Customer } from "./create-item";

/** หน่วยของอัตราบนหัวหมวด (ตามตารางในสัญญา) */
const RATE_UNIT: Record<ServiceType, string> = {
  DARK_FIBER: "บาท/core/km/เดือน",
  SUBMARINE: "บาท/core/km/เดือน",
  OPGW: "บาท/core/km/เดือน",
  WAVELENGTH: "บาท/ความยาวคลื่น/km/เดือน",
  BANDWIDTH: "บาท/2 Mbps/วงจร/เดือน",
  SITE: "บาท/ตู้/เดือน",
  CONDUIT: "บาท/ท่อย่อย/km/เดือน",
};

type QCol = { field: "quantity" | "distanceKm" | "circuitCount"; head: string; required: boolean; mode: "decimal" | "numeric"; placeholder?: string };

const KM: QCol = { field: "distanceKm", head: "km", required: true, mode: "decimal" };

/** คอลัมน์ตัวเลขของแต่ละหมวด (ระหว่างคู่ต้นทาง–ปลายทางกับช่องใช้ร่วม) — ตามสเปกหัวข้อ "หมวดบริการและคอลัมน์" */
const QCOLS: Record<ServiceType, QCol[]> = {
  DARK_FIBER: [{ field: "quantity", head: "core", required: true, mode: "numeric" }, KM],
  SUBMARINE: [{ field: "quantity", head: "core", required: true, mode: "numeric" }, KM],
  OPGW: [{ field: "quantity", head: "core", required: true, mode: "numeric" }, KM],
  WAVELENGTH: [{ field: "quantity", head: "ความยาวคลื่น", required: true, mode: "numeric" }, KM],
  BANDWIDTH: [
    { field: "quantity", head: "Mbps", required: true, mode: "decimal" },
    { field: "circuitCount", head: "วงจร", required: false, mode: "numeric", placeholder: "1" },
  ],
  SITE: [{ field: "quantity", head: "ตู้", required: true, mode: "decimal" }],
  CONDUIT: [{ field: "quantity", head: "ท่อย่อย", required: true, mode: "numeric" }, KM],
};

const ADD_LABEL: Record<ServiceType, string> = {
  DARK_FIBER: "+ เพิ่มเส้นทาง",
  SUBMARINE: "+ เพิ่มเส้นทาง",
  OPGW: "+ เพิ่มเส้นทาง",
  WAVELENGTH: "+ เพิ่มเส้นทาง",
  CONDUIT: "+ เพิ่มเส้นทาง",
  BANDWIDTH: "+ เพิ่มวงจร",
  SITE: "+ เพิ่มสถานที่",
};

/** ช่องของแถวที่แสดงข้อความ error ใต้แถว (rate แสดงที่หัวหมวด) — ข้อความของ quantity รวมข้อความ core เกินเส้นทางด้วย */
const ROW_ERROR_FIELDS = ["serviceType", "origin", "destination", "quantity", "distanceKm", "circuitCount", "fiberSegmentId", "conduitRouteId", "bandwidthRouteId", "cableType", "coreNumbers", "sharedWith", "shareRatio", "monthlyAmount", "note"] as const;

const LIGHT_CIRCLE: ServiceType[] = ["BANDWIDTH", "CONDUIT"];

const th = "px-2 py-2 text-xs font-medium whitespace-nowrap text-ink-muted";
const td = "px-2 py-2 align-top";
const num = cn(smallInput, "min-w-0 px-2 text-right tabular-nums");
const linkBtn = "inline-flex min-h-10 items-center rounded-control px-2 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring";
const trashBtn = "inline-flex size-10 shrink-0 items-center justify-center rounded-control text-danger outline-none hover:bg-danger/10 focus-visible:ring-2 focus-visible:ring-ring";

const hasData = (l: LineDraft) => [l.origin, l.destination, l.quantity, l.distanceKm, l.circuitCount, l.monthlyAmount, l.coreNumbers, l.note].some((v) => v.trim()) || l.sharedWith.length > 0;

const kmText = (v: string) => Number(v).toLocaleString("en-US", { maximumFractionDigits: 3 });

/** ปุ่มเลือกบริษัทที่ใช้ร่วมของแถว → Popover เลือกได้หลายบริษัท; มีบริษัท = แถวใช้ร่วม แสดง ÷ n */
function SharePopover({
  id,
  row,
  customers,
  exclude,
  value,
  error,
  onChange,
  onCreate,
}: {
  id: string;
  row: number;
  customers: Customer[];
  exclude: string;
  value: string[];
  error?: string;
  onChange: (ids: string[]) => void;
  onCreate: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const n = 1 + value.length;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <button
            type="button"
            id={id}
            aria-label={`เลือกบริษัทที่ใช้ร่วม แถว ${row}`}
            aria-describedby={error ? `${id}-error` : undefined}
            title="ใช้ร่วมกับ"
            className={cn(
              "inline-flex h-10 min-w-10 items-center justify-center gap-1 rounded-control px-2 text-sm font-medium tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
              value.length
                ? "bg-brand-purple-soft text-primary hover:bg-brand-purple-soft/70"
                : "border border-input bg-transparent text-ink-muted hover:bg-brand-purple-soft hover:text-primary",
              error && "border border-danger",
            )}
          />
        }
      >
        {value.length ? <>÷ {n}</> : <Users className="size-4" aria-hidden="true" />}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-3 p-3">
        <p className="text-base font-semibold text-ink">ใช้ร่วมกับ</p>
        <PartnerPicker
          id={`${id}-picker`}
          label={null}
          hint="เลือกบริษัทที่หารค่าบริการของแถวนี้"
          customers={customers}
          value={value}
          exclude={exclude}
          onChange={onChange}
          onCreate={(name) => {
            setOpen(false);
            onCreate(name);
          }}
          error={error}
        />
      </PopoverContent>
    </Popover>
  );
}

/**
 * หมวดบริการ 1 หมวด = 1 การ์ด + ตารางแบบผนวกของสัญญา
 * `lines` = แถวของหมวดนี้ (ต่อเนื่องกันในระยะ) เริ่มที่ index `startIndex` ของรายการทั้งระยะ — index นี้คือ path ของ error จาก server
 */
export function ServiceSection({
  type,
  no,
  lines,
  startIndex,
  pathPrefix,
  errors,
  segments,
  ductRoutes,
  bandwidthRoutes,
  points,
  customers,
  mainCustomerId,
  onCreatePartner,
  onChange,
  onRemove,
}: {
  type: ServiceType;
  /** เลขลำดับหมวดในระยะ (วงกลมหน้าหัวหมวด) */
  no: number;
  lines: LineDraft[];
  startIndex: number;
  pathPrefix: string;
  errors: Record<string, string>;
  segments: SegmentOption[];
  /** จุดท่อร้อยสายในทะเบียน — ใช้กับรายการ CONDUIT */
  ductRoutes: RouteLite[];
  /** เส้นทาง Bandwidth ในทะเบียน — ใช้กับรายการ BANDWIDTH */
  bandwidthRoutes: BandwidthRouteLite[];
  points: string[];
  /** รายชื่อบริษัททั้งหมด (ใช้เลือกคู่ใช้ร่วมของแถวและแสดงชื่อ) */
  customers: Customer[];
  /** คู่สัญญาหลักของสัญญา — ไม่ให้เลือกเป็นคู่ใช้ร่วม */
  mainCustomerId: string;
  /** พิมพ์ชื่อบริษัทใหม่จากช่องเลือกของแถวที่ k → ฟอร์มเปิดแผ่นเพิ่มบริษัทแล้วเติมให้แถวนั้น */
  onCreatePartner: (k: number, name: string) => void;
  onChange: (next: LineDraft[]) => void;
  onRemove: () => void;
}) {
  const label = SERVICE_TYPE_LABEL[type];
  const isFiber = FIBER_TYPES.includes(type);
  const isSite = type === "SITE";
  const isDuct = type === "CONDUIT";
  const isBandwidth = type === "BANDWIDTH";
  const isCore = UNIT_OF[type] === "CORE";
  const qcols = QCOLS[type];
  const path = (k: number) => `${pathPrefix}.${startIndex + k}`;
  const first = lines[0];
  const rate = first?.rate ?? "";
  const cable = first?.cableType || "ADSS";
  const calc = computePhase(lines);
  // แถว "รายละเอียดเพิ่ม" ที่ผู้ใช้เปิดเอง (key = index ในหมวด) — แถวที่มีค่าหรือมี error เปิดอยู่เสมอ
  const [extra, setExtra] = useState<Record<number, { core?: boolean; note?: boolean }>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);

  /** เปลี่ยนต้นทาง/ปลายทาง/ชนิดสาย → ปลดช่วงสายที่ผูกไว้ (ให้ระบบจับคู่ใหม่ตอนบันทึก) และเติม km จากช่วงสายที่เจอถ้ายังว่าง */
  const applyRoute = (prev: LineDraft, next: LineDraft): LineDraft => {
    if (isDuct && (prev.origin !== next.origin || prev.destination !== next.destination)) {
      const out = { ...next, conduitRouteId: "" };
      const hit = out.origin.trim() ? findDuctRoute(ductRoutes, out.origin, out.destination.trim() || null) : null;
      if (hit && !out.distanceKm.trim()) out.distanceKm = hit.distanceKm;
      return out;
    }
    if (isBandwidth && (prev.origin !== next.origin || prev.destination !== next.destination)) return { ...next, bandwidthRouteId: "" };
    if (!isFiber || (prev.origin === next.origin && prev.destination === next.destination && prev.cableType === next.cableType)) return next;
    const out = { ...next, fiberSegmentId: "" };
    if (out.origin.trim() && out.destination.trim() && !out.distanceKm.trim()) {
      const hit = findSegment(segments as SegmentLite[], type, out.cableType || null, out.origin, out.destination);
      if (hit) out.distanceKm = hit.distanceKm;
    }
    return out;
  };

  const setRow = (k: number, patch: Partial<LineDraft>) => onChange(lines.map((l, j) => (j === k ? applyRoute(l, { ...l, ...patch }) : l)));
  const setAll = (patch: Partial<LineDraft>) => onChange(lines.map((l) => applyRoute(l, { ...l, ...patch })));

  const addRow = () => {
    const base = emptyLine(type);
    onChange([...lines, { ...base, rate: rate || base.rate, cableType: type === "DARK_FIBER" ? ((first?.cableType || "ADSS") as LineDraft["cableType"]) : base.cableType }]);
    requestAnimationFrame(() => document.getElementById(`${pathPrefix}.${startIndex + lines.length}.origin`)?.focus());
  };
  const removeRow = (k: number) => {
    if (lines.length === 1) return hasData(lines[0]) ? setConfirmOpen(true) : onRemove();
    onChange(lines.filter((_, j) => j !== k));
    setExtra((e) => Object.fromEntries(Object.entries(e).filter(([i]) => Number(i) !== k).map(([i, v]) => [Number(i) > k ? Number(i) - 1 : Number(i), v])));
  };

  // Enter ในตาราง = ไม่ส่งฟอร์ม; Enter ที่ช่องสุดท้ายของแถวสุดท้าย = เพิ่มแถวแล้วโฟกัสช่องแรก
  const onKeyDown = (e: KeyboardEvent<HTMLTableElement>) => {
    const t = e.target;
    if (e.key !== "Enter" || !(t instanceof HTMLInputElement) || t.type === "checkbox") return;
    e.preventDefault();
    if (t.dataset.lastInput === "true") addRow();
  };

  const rateError = lines.map((_, k) => errors[`${path(k)}.rate`]).find(Boolean);
  const headId = `${pathPrefix}.section.${type}`;

  return (
    <section aria-labelledby={headId} className="overflow-hidden rounded-card border border-border bg-card">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-divider px-3 py-2.5 sm:px-4">
        <span aria-hidden="true" className={cn("flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold tabular-nums", SERVICE_DOT[type], LIGHT_CIRCLE.includes(type) ? "text-primary" : "text-white")}>
          {no}
        </span>
        <h3 id={headId} className="text-base font-semibold text-primary">
          {label}
        </h3>
        {type === "DARK_FIBER" && (
          <div role="group" aria-label="ชนิดสาย" className="inline-flex overflow-hidden rounded-control border border-input text-sm">
            {(["ADSS", "FIG8"] as const).map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={cable === c}
                onClick={() => setAll({ cableType: c })}
                className={cn("min-h-8 px-3 outline-none focus-visible:ring-2 focus-visible:ring-ring", cable === c ? "bg-primary font-medium text-white" : "bg-surface text-ink hover:bg-brand-purple-soft")}
              >
                {c === "FIG8" ? "Fig-8" : "ADSS"}
              </button>
            ))}
          </div>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <label htmlFor={`${path(0)}.rate`} className="text-ink-muted">
            อัตรา
          </label>
          <input {...fp(`${path(0)}.rate`, errors)} value={rate} onChange={(e) => setAll({ rate: e.target.value })} inputMode="decimal" className={cn(smallInput, "w-24 px-2 text-right tabular-nums")} />
          <span className="text-ink-muted">{RATE_UNIT[type]}</span>
          <Popover open={confirmOpen} onOpenChange={setConfirmOpen}>
            {lines.some(hasData) ? (
              <PopoverTrigger render={<button type="button" aria-label={`ลบหมวด ${label}`} title="ลบหมวด" className={trashBtn} />}><Trash2 aria-hidden="true" className="size-4" /></PopoverTrigger>
            ) : (
              <button type="button" onClick={onRemove} aria-label={`ลบหมวด ${label}`} title="ลบหมวด" className={trashBtn}>
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            )}
            <PopoverContent align="end" className="w-64">
              <p>
                ลบหมวด {label} พร้อม {lines.length} แถวที่กรอกไว้?
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setConfirmOpen(false)} className={linkBtn}>
                  ยกเลิก
                </button>
                <button type="button" onClick={onRemove} className={cn(linkBtn, "bg-danger/10 text-danger hover:bg-danger/15")}>
                  ลบหมวด
                </button>
              </div>
            </PopoverContent>
          </Popover>
        </div>
        {rateError && (
          <p id={`${path(0)}.rate-error`} role="alert" className="basis-full text-right text-xs break-words whitespace-normal text-danger">
            อัตรา: {rateError}
          </p>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] table-fixed text-sm" onKeyDown={onKeyDown}>
          <colgroup>
            <col className="w-8" />
            <col />
            {qcols.map((c) => (
              <col key={c.field} className={c.field === "distanceKm" ? "w-[72px]" : "w-16"} />
            ))}
            <col className="w-16" />
            <col className="w-28" />
            <col className="w-11" />
          </colgroup>
          <thead className="bg-brand-purple-soft">
            <tr>
              <th scope="col" className={cn(th, "text-left")}>
                <span className="sr-only">ลำดับ</span>
              </th>
              <th scope="col" className={cn(th, "text-left")}>
                {isSite ? "สถานที่" : "ต้นทาง → ปลายทาง"}
                <span className="text-danger" aria-hidden="true">
                  {" "}
                  *
                </span>
                {type === "BANDWIDTH" && <span className="font-normal text-ink-subtle"> (ปลายทางไม่บังคับ)</span>}
              </th>
              {qcols.map((c) => (
                <th key={c.field} scope="col" className={cn(th, "text-right")}>
                  {c.head}
                  {c.required && (
                    <span className="text-danger" aria-hidden="true">
                      {" "}
                      *
                    </span>
                  )}
                </th>
              ))}
              <th scope="col" className={cn(th, "text-center")}>
                ใช้ร่วม
              </th>
              <th scope="col" className={cn(th, "text-right")}>
                บาท/เดือน
              </th>
              <th scope="col" className={th}>
                <span className="sr-only">ลบแถว</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, k) => {
              const p = path(k);
              const err = (f: string) => errors[`${p}.${f}`];
              const rowErrors = ROW_ERROR_FIELDS.filter((f) => err(f));
              const own = parseNum(l.monthlyAmount);
              const calcRow = computeLine(l);
              const rowN = 1 + l.sharedWith.length;
              const full = rowN > 1 && !own ? computeLine({ ...l, sharedWith: [] }) : null;
              const partnerNames = l.sharedWith.map((id) => customers.find((c) => c.id === id)?.companyName).filter((x): x is string => !!x);
              const seg = isFiber ? (l.fiberSegmentId ? segments.find((s) => s.id === l.fiberSegmentId) : findSegment(segments as SegmentLite[], type, l.cableType || null, l.origin, l.destination)) : null;
              const bothEnds = !!l.origin.trim() && !!l.destination.trim();
              const duct = isDuct ? (l.conduitRouteId ? ductRoutes.find((r) => r.id === l.conduitRouteId) : findDuctRoute(ductRoutes, l.origin, l.destination.trim() || null)) : null;
              const bwRoute = isBandwidth && !!l.origin.trim() ? (l.bandwidthRouteId ? bandwidthRoutes.find((r) => r.id === l.bandwidthRouteId) : findBandwidthRoute(bandwidthRoutes, l.origin, l.destination.trim() || null)) : null;
              // ยึดต้นทางก่อน: ปลายทางที่เชื่อมกับต้นทางนี้อยู่แล้วในระบบ → แนะนำเป็นคู่เส้นทาง
              const pairs = isFiber ? pairedEnds(segments as SegmentLite[], type, l.cableType || null, l.origin) : [];
              const kmDiffers = !!seg && !!l.distanceKm.trim() && Number(l.distanceKm) !== Number(seg.distanceKm);
              const showCore = isCore && (!!extra[k]?.core || !!l.coreNumbers.trim() || !!err("coreNumbers"));
              const showNote = !!extra[k]?.note || !!l.note.trim() || !!err("note");
              const isLast = k === lines.length - 1;
              return (
                <Fragment key={k}>
                  <tr className="border-t border-divider">
                    <td className={cn(td, "pt-4 text-ink-subtle tabular-nums")}>{k + 1}</td>
                    <td className={td}>
                      {isSite ? (
                        <PointInput id={`${p}.origin`} label={`สถานที่ แถว ${k + 1}`} value={l.origin} onChange={(v) => setRow(k, { origin: v })} points={points} placeholder="สถานที่ติดตั้ง" invalid={!!err("origin")} describedBy={err("origin") ? `${p}.origin-error` : undefined} />
                      ) : (
                        <div className="@container">
                        <div className="grid grid-cols-[minmax(0,1fr)_14px_minmax(0,1fr)] items-center gap-1">
                          <div className="min-w-0">
                            <PointInput id={`${p}.origin`} label={`ต้นทาง แถว ${k + 1}`} value={l.origin} onChange={(v) => setRow(k, { origin: v })} points={points} placeholder="ต้นทาง" invalid={!!err("origin")} describedBy={err("origin") ? `${p}.origin-error` : undefined} />
                          </div>
                          <span aria-hidden="true" className="text-center text-ink-subtle">
                            →
                          </span>
                          <PointInput
                            id={`${p}.destination`}
                            label={`ปลายทาง แถว ${k + 1}`}
                            value={l.destination}
                            onChange={(v) => setRow(k, { destination: v })}
                            points={points}
                            suggested={pairs.map((x) => ({ name: x.name, hint: `มีในระบบ · ${kmText(x.distanceKm)} km` }))}
                            placeholder={type === "BANDWIDTH" ? "ปลายทาง (ถ้ามี)" : isDuct ? "ปลายทาง (จุดเดียวเว้นว่าง)" : "ปลายทาง"}
                            invalid={!!err("destination")}
                            describedBy={err("destination") ? `${p}.destination-error` : undefined}
                          />
                        </div>
                        </div>
                      )}
                      {partnerNames.length > 0 && <p className="mt-1 text-xs break-words whitespace-normal text-ink-muted">ใช้ร่วมกับ: {partnerNames.join(", ")}</p>}
                      {isDuct && !!l.origin.trim() && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {duct ? (
                            <span className="inline-flex h-5 items-center rounded-full bg-success/10 px-2 text-xs text-success">✓ มีในทะเบียนท่อ · {subductCapacity(duct.mainDucts)} ท่อย่อย</span>
                          ) : (
                            <span className="inline-flex h-5 items-center rounded-full bg-brand-gold/15 px-2 text-xs text-primary ring-1 ring-brand-gold ring-inset">ใหม่ · จะสร้างจุดนี้ในทะเบียนท่อ (1 ท่อใหญ่ · 3 ท่อย่อย)</span>
                          )}
                        </div>
                      )}
                      {isBandwidth && !!l.origin.trim() && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {bwRoute ? (
                            <span className="inline-flex h-5 items-center rounded-full bg-success/10 px-2 text-xs text-success">✓ ใช้เส้นทางเดิมในทะเบียน</span>
                          ) : (
                            l.bandwidthRouteId ? (
                              <span className="inline-flex h-5 items-center rounded-full bg-danger/10 px-2 text-xs text-danger">เส้นทางถูกซ่อน/ลบ — แก้ต้นทางหรือปลายทางเพื่อจับคู่ใหม่</span>
                            ) : (
                              <span className="inline-flex h-5 items-center rounded-full bg-brand-gold/15 px-2 text-xs text-primary ring-1 ring-brand-gold ring-inset">ใหม่ · จะสร้างเส้นทางนี้ในทะเบียน Bandwidth</span>
                            )
                          )}
                        </div>
                      )}
                      {isFiber && bothEnds && (
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          {seg ? (
                            <span className="inline-flex h-5 items-center rounded-full bg-success/10 px-2 text-xs text-success">✓ มีในระบบ</span>
                          ) : (
                            <span className="inline-flex h-5 items-center rounded-full bg-brand-gold/15 px-2 text-xs text-primary ring-1 ring-brand-gold ring-inset">ใหม่ · จะบันทึกเส้นทางนี้เพิ่มในระบบ</span>
                          )}
                          {kmDiffers && seg && (
                            <span className="inline-flex h-5 items-center rounded-full bg-brand-gold/15 px-2 text-xs text-primary tabular-nums ring-1 ring-brand-gold ring-inset">km ต่างจากในระบบ ({kmText(seg.distanceKm)})</span>
                          )}
                        </div>
                      )}
                    </td>
                    {qcols.map((c) => (
                      <td key={c.field} className={td}>
                        <input
                          {...fp(`${p}.${c.field}`, errors)}
                          aria-label={`${c.head} แถว ${k + 1}`}
                          value={l[c.field]}
                          onChange={(e) => setRow(k, { [c.field]: e.target.value })}
                          inputMode={c.mode}
                          placeholder={c.placeholder}
                          className={num}
                        />
                      </td>
                    ))}
                    <td className={cn(td, "pt-3 text-center")}>
                      <SharePopover
                        id={`${p}.sharedWith`}
                        row={k + 1}
                        customers={customers}
                        exclude={mainCustomerId}
                        value={l.sharedWith}
                        error={err("sharedWith")}
                        onChange={(sharedWith) => setRow(k, { sharedWith })}
                        onCreate={(name) => onCreatePartner(k, name)}
                      />
                    </td>
                    <td className={td}>
                      <input
                        {...fp(`${p}.monthlyAmount`, errors)}
                        aria-label={`บาท/เดือน แถว ${k + 1}`}
                        value={l.monthlyAmount}
                        onChange={(e) => setRow(k, { monthlyAmount: e.target.value })}
                        inputMode="decimal"
                        placeholder={calcRow ? formatBaht(calcRow) : "0.00"}
                        data-last-input={isLast ? "true" : undefined}
                        className={cn(num, calcRow && "placeholder:text-ink")}
                      />
                      {full && calcRow && <p className="mt-0.5 text-right text-xs whitespace-nowrap text-ink-subtle tabular-nums">{`${formatBaht(full)} ÷ ${rowN}`}</p>}
                    </td>
                    <td className={cn(td, "px-0 text-center")}>
                      <button type="button" onClick={() => removeRow(k)} aria-label={`ลบแถว ${k + 1}`} title="ลบแถว" className={trashBtn}>
                        <Trash2 aria-hidden="true" className="size-4" />
                      </button>
                    </td>
                  </tr>
                  {(showCore || showNote) && (
                    <tr>
                      <td />
                      <td colSpan={qcols.length + 4} className="px-2 pb-2 whitespace-normal">
                        <div className="flex flex-wrap gap-2">
                          {showCore && (
                            <input
                              {...fp(`${p}.coreNumbers`, errors)}
                              aria-label={`เลข core แถว ${k + 1}`}
                              value={l.coreNumbers}
                              onChange={(e) => setRow(k, { coreNumbers: e.target.value })}
                              placeholder="เลข core เช่น 4, 11 (ว่าง = รอระบุ)"
                              className={cn(smallInput, "min-w-48 flex-1 tabular-nums")}
                            />
                          )}
                          {showNote && (
                            <input {...fp(`${p}.note`, errors)} aria-label={`หมายเหตุ แถว ${k + 1}`} value={l.note} onChange={(e) => setRow(k, { note: e.target.value })} maxLength={500} placeholder="หมายเหตุ" className={cn(smallInput, "min-w-48 flex-1")} />
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                  {pairs.length > 0 && !l.destination.trim() && (
                    <tr>
                      <td />
                      <td colSpan={qcols.length + 4} className="px-2 pb-2">
                        <div role="group" aria-label={`ปลายทางที่มีในระบบ แถว ${k + 1}`} className="overflow-hidden rounded-control border border-input bg-surface">
                          <p className="flex items-center gap-3 border-b border-divider bg-brand-purple-soft/50 px-3 py-1.5 text-xs font-medium text-ink-muted">
                            <span className="min-w-0 flex-1">ปลายทาง</span>
                            <span className="shrink-0">ระยะทาง</span>
                          </p>
                          <ul className="divide-y divide-divider">
                            {pairs.slice(0, 5).map((x) => (
                              <li key={x.name}>
                                <button
                                  type="button"
                                  onClick={() => setRow(k, { destination: x.name, distanceKm: x.distanceKm })}
                                  className="flex min-h-9 w-full items-center gap-3 px-3 text-left text-sm text-ink outline-none hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                                >
                                  <span className="min-w-0 flex-1 truncate" title={x.name}>
                                    {x.name}
                                  </span>
                                  <span className="shrink-0 whitespace-nowrap text-ink-muted tabular-nums">{kmText(x.distanceKm)} km</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                          {pairs.length > 5 && <p className="border-t border-divider px-3 py-1.5 text-xs text-ink-muted">และอีก {pairs.length - 5} เส้นทาง · พิมพ์ในช่องปลายทางเพื่อค้นหา</p>}
                        </div>
                      </td>
                    </tr>
                  )}
                  {rowErrors.length > 0 && (
                    <tr>
                      <td />
                      <td colSpan={qcols.length + 4} className="px-2 pb-2 whitespace-normal">
                        {rowErrors.map((f) => (
                          <p key={f} id={`${p}.${f}-error`} role="alert" className="text-xs break-words whitespace-normal text-danger">
                            {err(f)}
                          </p>
                        ))}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {type === "DARK_FIBER" && !calc.adssAdjustment.isZero() && (
              <tr className="border-t border-divider bg-cream/60">
                <td />
                <td className={td} colSpan={qcols.length + 2}>
                  ค่าบำรุงรักษา <span className="text-xs text-ink-subtle">(ส่วนเพิ่มขั้นต่ำ ADSS)</span>
                </td>
                <td className={cn(td, "text-right whitespace-nowrap tabular-nums")}>{formatBaht(calc.adssAdjustment)}</td>
                <td />
              </tr>
            )}
            <tr className="border-t border-border bg-cream font-semibold">
              <td />
              <td className={td} colSpan={qcols.length + 2}>
                รวม {label}
              </td>
              <td className={cn(td, "text-right whitespace-nowrap text-primary tabular-nums")}>{formatBaht(calc.total)}</td>
              <td />
            </tr>
          </tbody>
        </table>
      </div>
      <div className="border-t border-dashed border-input px-2 py-1">
        <button type="button" onClick={addRow} className={linkBtn}>
          {ADD_LABEL[type]}
        </button>
      </div>
    </section>
  );
}
