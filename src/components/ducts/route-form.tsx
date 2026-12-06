"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/app/(app)/ducts/actions";
import { CancelButton, serializeForm } from "@/components/customers/cancel-button";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { LocationFields } from "@/components/fiber/segment-form";
import { buttonVariants } from "@/components/ui/button";
import { MAIN_DUCT_OPTIONS } from "@/lib/ducts/labels";
import type { SegmentFormOptions } from "@/lib/fiber/load";
import { cn } from "@/lib/utils";

export type RouteFormValues = {
  origin: string;
  destination: string | null;
  distanceKm: string;
  mainDucts: number;
  regionId: string | null;
  province: string | null;
  district: string | null;
  note: string | null;
};

const EMPTY: RouteFormValues = { origin: "", destination: null, distanceKm: "", mainDucts: 1, regionId: null, province: null, district: null, note: null };

export function RouteForm({
  action,
  initial = EMPTY,
  options,
  cancelHref,
  submitLabel,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: RouteFormValues;
  options: SegmentFormOptions;
  cancelHref: string;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const e = state.errors ?? {};
  // หลัง submit ไม่ผ่าน ให้คงค่าที่ผู้ใช้กรอก (form action รีเซ็ตฟอร์มเสมอ)
  const v = state.values;
  const val = (k: keyof RouteFormValues, init: string) => v?.[k] ?? init;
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
        <Field id="origin" label="ชื่อจุด / ต้นทาง" required error={e.origin}>
          <input {...fieldProps("origin", e.origin)} defaultValue={val("origin", initial.origin)} required maxLength={200} placeholder="เช่น จุดทางลอดข้ามถนน … (ตัวอย่าง)" className={cn(inputCls, "h-11")} />
        </Field>
        <Field id="destination" label="ปลายทาง" hint="เว้นว่าง = จุดเดียว" error={e.destination}>
          <input {...fieldProps("destination", e.destination, "เว้นว่าง = จุดเดียว")} defaultValue={val("destination", initial.destination ?? "")} maxLength={200} placeholder="ถ้าเป็นต้นทาง→ปลายทาง" className={cn(inputCls, "h-11")} />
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
            placeholder="เช่น 0.05"
            className={cn(inputCls, "h-11 tabular-nums")}
          />
        </Field>
        <Field id="mainDucts" label="จำนวนท่อใหญ่" required hint="ท่อใหญ่ละ 3 ท่อย่อย" error={e.mainDucts}>
          <FormSelect {...fieldProps("mainDucts", e.mainDucts, "ท่อใหญ่ละ 3 ท่อย่อย")} defaultValue={val("mainDucts", String(initial.mainDucts))} className={cn(inputCls, "h-11 pr-8")}>
            {MAIN_DUCT_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} ท่อ ({n * 3} ท่อย่อย)
              </option>
            ))}
          </FormSelect>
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
