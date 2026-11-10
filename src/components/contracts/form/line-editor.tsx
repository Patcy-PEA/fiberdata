"use client";

import { Trash2 } from "lucide-react";
import { Field, inputCls } from "@/components/customers/form-bits";
import type { ServiceType } from "@/generated/prisma/enums";
import { DEFAULT_RATES, formatBaht } from "@/lib/billing";
import { CABLE_LABEL, QUANTITY_UNIT_LABEL, SERVICE_ORDER, SERVICE_TYPE_LABEL, SERVICE_TYPES } from "@/lib/contracts/labels";
import type { SegmentOption } from "@/lib/contracts/load-form";
import { computeLine, emptyLine, FIBER_TYPES, NEEDS_KM, parseNum, UNIT_OF, type LineDraft } from "@/lib/contracts/validate";
import { cn } from "@/lib/utils";

export const smallInput = cn(inputCls, "h-10 text-sm");

/** props ของช่องกรอกที่ผูก error ตาม path */
export function fp(path: string, errors: Record<string, string>) {
  const err = errors[path];
  return { id: path, "aria-invalid": err ? true : undefined, "aria-describedby": err ? `${path}-error` : undefined };
}

const segLabel = (s: SegmentOption) =>
  `${s.nodeA} → ${s.nodeB} · ${Number(s.distanceKm).toLocaleString("en-US", { maximumFractionDigits: 3 })} km${s.regionCode ? ` · ${s.regionCode}` : ""} · ว่าง ${s.freeCores}/${s.totalCores}`;

export function LineEditor({
  line,
  index,
  path,
  errors,
  segments,
  onChange,
  onRemove,
}: {
  line: LineDraft;
  index: number;
  path: string;
  errors: Record<string, string>;
  segments: SegmentOption[];
  onChange: (next: LineDraft) => void;
  onRemove?: () => void;
}) {
  const t = line.serviceType;
  const set = (patch: Partial<LineDraft>) => onChange({ ...line, ...patch });
  const e = (f: keyof LineDraft) => errors[`${path}.${f}`];
  const p = (f: keyof LineDraft) => fp(`${path}.${f}`, errors);
  const calc = computeLine(line);
  const own = parseNum(line.monthlyAmount);
  const isFiber = !!t && FIBER_TYPES.includes(t);
  const unit = t ? QUANTITY_UNIT_LABEL[UNIT_OF[t]] : "";

  const changeType = (next: ServiceType | "") => {
    // เปลี่ยนประเภท → อัตราตั้งต้นใหม่ ถ้ายังเป็นอัตราตั้งต้นของประเภทเดิม/ว่าง
    const keepRate = line.rate && t && line.rate !== String(DEFAULT_RATES[t]);
    set({
      serviceType: next,
      rate: keepRate ? line.rate : next ? String(DEFAULT_RATES[next]) : "",
      fiberSegmentId: next && FIBER_TYPES.includes(next) ? line.fiberSegmentId : "",
      coreNumbers: next && UNIT_OF[next] === "CORE" ? line.coreNumbers : "",
      circuitCount: next === "BANDWIDTH" ? line.circuitCount : "",
      destination: next === "SITE" ? "" : line.destination,
    });
  };

  const pickSegment = (id: string) => {
    const s = segments.find((x) => x.id === id);
    if (!s) return set({ fiberSegmentId: "" });
    set({ fiberSegmentId: id, origin: s.nodeA, destination: s.nodeB, distanceKm: s.distanceKm, cableType: (s.cableType ?? line.cableType) as LineDraft["cableType"] });
  };

  return (
    <fieldset className="rounded-control border border-divider bg-surface px-4 pt-3 pb-4">
      <legend className="sr-only">รายการที่ {index + 1}</legend>
      <div className="mb-3 flex items-center gap-3">
        <span className="flex size-7 items-center justify-center rounded-full bg-brand-purple-tint text-sm font-semibold text-primary tabular-nums">{index + 1}</span>
        <p className="min-w-0 flex-1 text-sm text-ink-muted">
          {calc || own ? (
            <>
              ค่าบริการ <span className="font-semibold text-primary tabular-nums">{formatBaht(own ?? calc!)}</span> บาท/เดือน
              {own && calc && !own.eq(calc) && <span className="text-ink-subtle"> (สูตร {formatBaht(calc)})</span>}
            </>
          ) : (
            "กรอกข้อมูลเพื่อคำนวณค่าบริการ"
          )}
        </p>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            aria-label={`ลบรายการที่ ${index + 1}`}
            className="flex size-10 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-danger/5 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* วัดความกว้างจากกล่องรายการ (ฟอร์มอยู่ข้าง PDF จึงแคบกว่าจอ) */}
      <div className="@container">
        <div className="grid gap-3 @lg:grid-cols-2 @2xl:grid-cols-4">
          <Field id={`${path}.serviceType`} label="ประเภทบริการ" required error={e("serviceType")}>
            <select {...p("serviceType")} value={t} onChange={(ev) => changeType(ev.target.value as ServiceType | "")} className={cn(smallInput, "pr-8")}>
              <option value="">— เลือก —</option>
              {SERVICE_TYPES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </Field>
          {isFiber ? (
            <Field id={`${path}.fiberSegmentId`} label="ช่วงสาย" error={e("fiberSegmentId")} className="@2xl:col-span-3">
              <select {...p("fiberSegmentId")} value={line.fiberSegmentId} onChange={(ev) => pickSegment(ev.target.value)} className={cn(smallInput, "pr-8")}>
                <option value="">— ไม่ผูกช่วงสาย (ระบุภายหลัง) —</option>
                {segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {segLabel(s)}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <div className="hidden @2xl:col-span-3 @2xl:block" />
          )}

          <Field id={`${path}.origin`} label={t === "SITE" ? "สถานที่ติดตั้ง" : "ต้นทาง"} required error={e("origin")} className={t === "SITE" ? "@lg:col-span-2 @2xl:col-span-4" : "@2xl:col-span-2"}>
            <input {...p("origin")} value={line.origin} onChange={(ev) => set({ origin: ev.target.value })} maxLength={300} className={smallInput} />
          </Field>
          {t !== "SITE" && (
            <Field id={`${path}.destination`} label="ปลายทาง" error={e("destination")} className="@2xl:col-span-2">
              <input {...p("destination")} value={line.destination} onChange={(ev) => set({ destination: ev.target.value })} maxLength={300} className={smallInput} />
            </Field>
          )}

          <Field id={`${path}.quantity`} label={`จำนวน${unit ? ` (${unit})` : ""}`} required error={e("quantity")}>
            <input {...p("quantity")} value={line.quantity} onChange={(ev) => set({ quantity: ev.target.value })} inputMode="decimal" className={cn(smallInput, "tabular-nums")} />
          </Field>
          {t === "BANDWIDTH" && (
            <Field id={`${path}.circuitCount`} label="จำนวนวงจร" error={e("circuitCount")}>
              <input
                {...p("circuitCount")}
                value={line.circuitCount}
                onChange={(ev) => set({ circuitCount: ev.target.value })}
                inputMode="numeric"
                placeholder="1"
                className={cn(smallInput, "tabular-nums")}
              />
            </Field>
          )}
          {t && NEEDS_KM.includes(t) && (
            <Field id={`${path}.distanceKm`} label="ระยะทาง (km)" required error={e("distanceKm")}>
              <input {...p("distanceKm")} value={line.distanceKm} onChange={(ev) => set({ distanceKm: ev.target.value })} inputMode="decimal" className={cn(smallInput, "tabular-nums")} />
            </Field>
          )}
          {t && UNIT_OF[t] === "CORE" && (
            <Field id={`${path}.coreNumbers`} label="หมายเลข core" error={e("coreNumbers")}>
              <input
                {...p("coreNumbers")}
                value={line.coreNumbers}
                onChange={(ev) => set({ coreNumbers: ev.target.value })}
                placeholder="เช่น 4, 11 (ว่าง = รอระบุ)"
                className={cn(smallInput, "tabular-nums")}
              />
            </Field>
          )}
          {t && isFiber && t !== "WAVELENGTH" && (
            <Field id={`${path}.cableType`} label="ชนิดสาย" error={e("cableType")}>
              <select {...p("cableType")} value={line.cableType} onChange={(ev) => set({ cableType: ev.target.value as LineDraft["cableType"] })} className={cn(smallInput, "pr-8")}>
                <option value="">— ไม่ระบุ —</option>
                {Object.entries(CABLE_LABEL).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field id={`${path}.rate`} label="อัตรา (บาท)" error={e("rate")}>
            <input {...p("rate")} value={line.rate} onChange={(ev) => set({ rate: ev.target.value })} inputMode="decimal" className={cn(smallInput, "tabular-nums")} />
          </Field>
          {t && (isFiber || t === "CONDUIT") && (
            <Field id={`${path}.shareRatio`} label="ใช้ร่วม (% ที่รับผิดชอบ)" error={e("shareRatio")}>
              <input
                {...p("shareRatio")}
                value={line.shareRatio}
                onChange={(ev) => set({ shareRatio: ev.target.value })}
                inputMode="decimal"
                placeholder="ว่าง = 100"
                className={cn(smallInput, "tabular-nums")}
              />
            </Field>
          )}
          <Field id={`${path}.monthlyAmount`} label="ค่าบริการ/เดือน (บาท)" error={e("monthlyAmount")}>
            <input
              {...p("monthlyAmount")}
              value={line.monthlyAmount}
              onChange={(ev) => set({ monthlyAmount: ev.target.value })}
              inputMode="decimal"
              placeholder={calc ? `${formatBaht(calc)} (ตามสูตร)` : "ตามสูตร"}
              className={cn(smallInput, "tabular-nums")}
            />
          </Field>
          <Field id={`${path}.note`} label="หมายเหตุ" error={e("note")} className="@lg:col-span-2">
            <input {...p("note")} value={line.note} onChange={(ev) => set({ note: ev.target.value })} maxLength={500} className={smallInput} />
          </Field>
        </div>
      </div>
    </fieldset>
  );
}

// ───────── รายการบริการจัดกลุ่มตามประเภท (หน้าตาเหมือนตารางในหน้ารายละเอียด) ─────────

/** ลำดับกลุ่ม: ตาม SERVICE_ORDER, รายการที่ยังไม่เลือกประเภทอยู่ท้าย */
const orderOf = (t: ServiceType | "") => (t ? SERVICE_ORDER[t] : Number.MAX_SAFE_INTEGER);

/** เรียงรายการตามประเภท (stable) — ลำดับนี้คือลำดับที่บันทึก (lineNo) และลำดับ index ของ error */
export const sortLines = (lines: LineDraft[]) => [...lines].sort((a, b) => orderOf(a.serviceType) - orderOf(b.serviceType));

const DOT: Record<ServiceType, string> = {
  DARK_FIBER: "bg-svc-df",
  SUBMARINE: "bg-svc-df",
  OPGW: "bg-svc-df",
  WAVELENGTH: "bg-svc-df",
  BANDWIDTH: "bg-svc-bw",
  SITE: "bg-svc-site",
  CONDUIT: "bg-svc-duct",
};

/** หน่วยของอัตรา (เหมือนหัวตารางหน้ารายละเอียด) */
const RATE_UNIT: Record<ServiceType, string> = {
  DARK_FIBER: "core/km",
  SUBMARINE: "core/km",
  OPGW: "core/km",
  WAVELENGTH: "ความยาวคลื่น/km",
  BANDWIDTH: "วงจร/2 Mbps",
  SITE: "สถานที่",
  CONDUIT: "ท่อย่อย/km",
};

/** อัตราบนหัวกลุ่ม — ทุกรายการใช้อัตราเดียวกันเท่านั้น (ต่างกัน → ดูอัตราในแต่ละรายการ) */
function rateHint(t: ServiceType, lines: LineDraft[]): string | null {
  const rates = lines.map((l) => parseNum(l.rate));
  const first = rates[0];
  if (!first || !rates.every((r) => r && r.eq(first))) return null;
  return `${formatBaht(first).replace(/\.00$/, "")} บาท/${RATE_UNIT[t]}/เดือน`;
}

const ADD_BUTTONS: { type: ServiceType | ""; label: string }[] = [
  { type: "DARK_FIBER", label: "+ Dark Fiber" },
  { type: "BANDWIDTH", label: "+ Bandwidth" },
  { type: "SITE", label: "+ สถานที่" },
  { type: "", label: "+ อื่น ๆ" },
];

/**
 * รายการบริการของ 1 ระยะ แยกเป็นกลุ่มตามประเภท — `lines` ต้องเรียงด้วย sortLines แล้ว
 * index ของรายการใน `lines` ใช้เป็น path ของ error (phases.n.lines.i)
 */
export function ServiceLineGroups({
  lines,
  pathPrefix,
  errors,
  segments,
  onChange,
}: {
  lines: LineDraft[];
  pathPrefix: string;
  errors: Record<string, string>;
  segments: SegmentOption[];
  onChange: (next: LineDraft[]) => void;
}) {
  const groups: { type: ServiceType | ""; items: { line: LineDraft; i: number }[] }[] = [];
  lines.forEach((line, i) => {
    const last = groups.at(-1);
    if (last && last.type === line.serviceType) last.items.push({ line, i });
    else groups.push({ type: line.serviceType, items: [{ line, i }] });
  });
  const update = (next: LineDraft[]) => onChange(sortLines(next));

  return (
    <div className="flex flex-col gap-4">
      {groups.map((g) => {
        const hint = g.type ? rateHint(g.type, g.items.map((x) => x.line)) : null;
        const headId = `${pathPrefix}.group.${g.type || "other"}`;
        return (
          <section key={g.type || "other"} aria-labelledby={headId} className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", g.type ? DOT[g.type] : "bg-ink-subtle")} />
              <h3 id={headId} className="text-base font-semibold text-primary">
                {g.type ? SERVICE_TYPE_LABEL[g.type] : "อื่น ๆ"}
              </h3>
              <span className="text-sm text-ink-muted tabular-nums">{g.items.length} รายการ</span>
              {hint && <span className="ml-auto rounded-lg bg-brand-purple-soft px-2 py-1 text-xs whitespace-nowrap text-primary tabular-nums">{hint}</span>}
              {!g.type && <span className="basis-full text-sm text-ink-muted">เลือกประเภทบริการ แล้วรายการจะย้ายไปอยู่ในกลุ่มของประเภทนั้น</span>}
            </div>
            {g.items.map(({ line, i }, k) => (
              <LineEditor
                key={i}
                line={line}
                index={k}
                path={`${pathPrefix}.${i}`}
                errors={errors}
                segments={segments}
                onChange={(next) => {
                  const sorted = sortLines(lines.map((x, j) => (j === i ? next : x)));
                  onChange(sorted);
                  // เปลี่ยนประเภทแล้วรายการย้ายไปกลุ่มใหม่ — ตามไปโฟกัสช่องประเภทที่ตำแหน่งใหม่ ไม่ให้คีย์บอร์ดหลุด
                  if (next.serviceType !== line.serviceType) {
                    const at = sorted.indexOf(next);
                    requestAnimationFrame(() => {
                      const el = document.getElementById(`${pathPrefix}.${at}.serviceType`);
                      el?.focus();
                      el?.scrollIntoView({ block: "center", behavior: "smooth" });
                    });
                  }
                }}
                onRemove={lines.length > 1 ? () => update(lines.filter((_, j) => j !== i)) : undefined}
              />
            ))}
          </section>
        );
      })}
      <div role="group" aria-label="เพิ่มรายการบริการ" className="flex flex-wrap gap-2">
        {ADD_BUTTONS.map((b) => (
          <button
            key={b.label}
            type="button"
            onClick={() => update([...lines, emptyLine(b.type)])}
            className="inline-flex min-h-10 items-center rounded-control border border-input bg-surface px-3 text-sm font-medium text-primary outline-none hover:border-brand-purple/40 hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
          >
            {b.label}
          </button>
        ))}
      </div>
    </div>
  );
}
