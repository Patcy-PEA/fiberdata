"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useActionState, useEffect, useRef, useState } from "react";
import type { FormState } from "@/app/(app)/fiber/actions";
import { CancelButton, serializeForm } from "@/components/customers/cancel-button";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import type { CableType } from "@/generated/prisma/enums";
import { resolveRegionId } from "@/lib/fiber/compute";
import { CABLE_TYPES } from "@/lib/fiber/labels";
import type { SegmentFormOptions } from "@/lib/fiber/load";
import { MAX_CORES } from "@/lib/fiber/validate";
import { cn } from "@/lib/utils";

export type SegmentFormValues = {
  nodeA: string;
  nodeB: string;
  cableType: CableType | null;
  fiberStandard: string | null;
  totalCores: number;
  distanceKm: string;
  regionId: string | null;
  province: string | null;
  district: string | null;
  note: string | null;
};

const EMPTY: SegmentFormValues = { nodeA: "", nodeB: "", cableType: null, fiberStandard: null, totalCores: 24, distanceKm: "", regionId: null, province: null, district: null, note: null };

const REGION_HINT = "ถ้าไม่เลือก ระบบหาเขตจากจังหวัด/อำเภอ";
const CORES_HINT = "ปกติ 24 — ลดจำนวนได้เมื่อ core ท้ายเส้นว่าง";

export function SegmentForm({
  action,
  initial = EMPTY,
  options,
  cancelHref,
  submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: SegmentFormValues;
  options: SegmentFormOptions;
  cancelHref: string;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const e = state.errors ?? {};
  // หลัง submit ไม่ผ่าน ให้คงค่าที่ผู้ใช้กรอก (form action รีเซ็ตฟอร์มเสมอ)
  const v = state.values;
  const val = (k: keyof SegmentFormValues, init: string) => v?.[k] ?? init;
  const formKey = v ? JSON.stringify(v) : "initial";
  const formRef = useRef<HTMLFormElement>(null);
  const snapshot = useRef<string | null>(null);
  useEffect(() => {
    if (formRef.current && snapshot.current === null) snapshot.current = serializeForm(formRef.current);
  }, []);
  const isDirty = () => !!formRef.current && snapshot.current !== null && serializeForm(formRef.current) !== snapshot.current;

  return (
    <form key={formKey} ref={formRef} action={formAction} noValidate className="flex max-w-[760px] flex-col gap-5 rounded-card border border-border bg-card px-5 py-6 shadow-card sm:px-7">
      <FormMessage message={state.message} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="nodeA" label="ต้นทาง" required error={e.nodeA}>
          <input {...fieldProps("nodeA", e.nodeA)} defaultValue={val("nodeA", initial.nodeA)} required maxLength={200} placeholder="เช่น สฟฟ.ตัวอย่าง 1" className={cn(inputCls, "h-11")} />
        </Field>
        <Field id="nodeB" label="ปลายทาง" required error={e.nodeB}>
          <input {...fieldProps("nodeB", e.nodeB)} defaultValue={val("nodeB", initial.nodeB)} required maxLength={200} placeholder="เช่น สฟฟ.ตัวอย่าง 2" className={cn(inputCls, "h-11")} />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="cableType" label="ชนิดสาย" error={e.cableType}>
          <FormSelect {...fieldProps("cableType", e.cableType)} defaultValue={val("cableType", initial.cableType ?? "")} className={cn(inputCls, "h-11 pr-8")}>
            <option value="">— ไม่ระบุ —</option>
            {CABLE_TYPES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </FormSelect>
        </Field>
        <Field id="fiberStandard" label="มาตรฐานเส้นใย" error={e.fiberStandard}>
          <input {...fieldProps("fiberStandard", e.fiberStandard)} defaultValue={val("fiberStandard", initial.fiberStandard ?? "")} maxLength={50} placeholder="เช่น G.652D" className={cn(inputCls, "h-11")} />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="distanceKm" label="ระยะทาง (km)" required hint="ทศนิยมไม่เกิน 3 ตำแหน่ง" error={e.distanceKm}>
          <input
            {...fieldProps("distanceKm", e.distanceKm, "ทศนิยมไม่เกิน 3 ตำแหน่ง")}
            defaultValue={val("distanceKm", initial.distanceKm)}
            required
            inputMode="decimal"
            maxLength={12}
            placeholder="เช่น 10.347"
            className={cn(inputCls, "h-11 tabular-nums")}
          />
        </Field>
        <Field id="totalCores" label="จำนวน core ทั้งเส้น" required hint={CORES_HINT} error={e.totalCores}>
          <input
            {...fieldProps("totalCores", e.totalCores, CORES_HINT)}
            defaultValue={val("totalCores", String(initial.totalCores))}
            required
            type="number"
            min={1}
            max={MAX_CORES}
            step={1}
            inputMode="numeric"
            className={cn(inputCls, "h-11 tabular-nums")}
          />
        </Field>
      </div>

      <LocationFields
        options={options}
        initialRegionId={val("regionId", initial.regionId ?? "")}
        initialProvince={val("province", initial.province ?? "")}
        initialDistrict={val("district", initial.district ?? "")}
        errors={{ regionId: e.regionId, province: e.province, district: e.district }}
      />

      <Field id="note" label="หมายเหตุ" error={e.note}>
        <textarea {...fieldProps("note", e.note)} defaultValue={val("note", initial.note ?? "")} rows={3} maxLength={1000} className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
      </Field>

      <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-5">
        <CancelButton href={cancelHref} isDirty={isDirty} />
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : submitLabel}
        </button>
      </div>
    </form>
  );
}

/**
 * จังหวัด + อำเภอ + เขต — เลือกจังหวัด/พิมพ์อำเภอแล้วตั้งเขตให้อัตโนมัติ (ใช้เขตรายอำเภอถ้าจังหวัดนั้นแยกเขต)
 * ผู้ใช้เปลี่ยนเขตเองได้; ถ้าเลือกเขตเองแล้ว ระบบไม่ทับ
 */
export function LocationFields({
  options,
  initialRegionId,
  initialProvince,
  initialDistrict,
  errors,
}: {
  options: SegmentFormOptions;
  initialRegionId: string;
  initialProvince: string;
  initialDistrict: string;
  errors: { regionId?: string; province?: string; district?: string };
}) {
  const [regionId, setRegionId] = useState(initialRegionId);
  const [province, setProvince] = useState(initialProvince);
  const [district, setDistrict] = useState(initialDistrict);
  // เขตที่ผู้ใช้เลือกเอง (หรือค่าที่บันทึกไว้เดิม) ไม่ถูกทับโดยการหาเขตอัตโนมัติ
  const [manual, setManual] = useState(initialRegionId !== "");
  const auto = (p: string, d: string) => {
    if (!manual) setRegionId(resolveRegionId(p || null, d || null, options.provinces) ?? "");
  };
  // จังหวัดเดิมที่ไม่อยู่ในรายการ (ข้อมูลนำเข้า) ยังเลือกคงไว้ได้
  const known = options.provinces.some((p) => p.name === province);

  return (
    <div className="grid gap-5 sm:grid-cols-3">
      <Field id="province" label="จังหวัด" error={errors.province}>
        <FormSelect
          {...fieldProps("province", errors.province)}
          value={province}
          onChange={(e) => {
            // เปลี่ยนจังหวัด → อำเภอเดิมใช้ไม่ได้แล้ว ล้างทิ้ง และหาเขตใหม่จากจังหวัดเสมอ (แม้เคยเลือกเขตเอง)
            setProvince(e.target.value);
            setDistrict("");
            setManual(false);
            setRegionId(resolveRegionId(e.target.value || null, null, options.provinces) ?? "");
          }}
          className={cn(inputCls, "h-11 pr-8")}
        >
          <option value="">— ไม่ระบุ —</option>
          {province && !known && <option value={province}>{province}</option>}
          {options.provinces.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </FormSelect>
      </Field>
      <Field id="district" label="อำเภอ" error={errors.district}>
        <input
          {...fieldProps("district", errors.district)}
          value={district}
          onChange={(e) => {
            setDistrict(e.target.value);
            auto(province, e.target.value);
          }}
          maxLength={100}
          placeholder="เช่น เมือง"
          className={cn(inputCls, "h-11")}
        />
      </Field>
      <Field id="regionId" label="เขต (กฟภ.)" hint={REGION_HINT} error={errors.regionId}>
        <FormSelect
          {...fieldProps("regionId", errors.regionId, REGION_HINT)}
          value={regionId}
          onChange={(e) => {
            // กลับไป "ตามจังหวัด" → หาเขตจากจังหวัด/อำเภอใหม่ทันที
            setRegionId(e.target.value || (resolveRegionId(province || null, district || null, options.provinces) ?? ""));
            setManual(e.target.value !== "");
          }}
          className={cn(inputCls, "h-11 pr-8")}
        >
          <option value="">— ตามจังหวัด —</option>
          {options.regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code} {r.office}
            </option>
          ))}
        </FormSelect>
      </Field>
    </div>
  );
}
