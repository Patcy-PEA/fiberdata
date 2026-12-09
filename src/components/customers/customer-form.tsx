"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useActionState, useEffect, useRef } from "react";
import type { FormState } from "@/app/(app)/customers/actions";
import { buttonVariants } from "@/components/ui/button";
import type { CustomerGroup } from "@/generated/prisma/enums";
import type { LocationOptions } from "@/lib/customers/load";
import { CUSTOMER_GROUPS } from "@/lib/customers/labels";
import { formatTaxId } from "@/lib/customers/validate";
import { cn } from "@/lib/utils";
import { CancelButton, serializeForm } from "./cancel-button";
import { Field, fieldProps, FormMessage, inputCls } from "./form-bits";
import { LocationFields } from "./location-fields";

export type CustomerFormValues = {
  companyName: string;
  taxId: string | null;
  customerGroup: CustomerGroup | null;
  address: string | null;
  regionIds: string[];
  provinceIds: string[];
};

const EMPTY: CustomerFormValues = { companyName: "", taxId: null, customerGroup: null, address: null, regionIds: [], provinceIds: [] };

export function CustomerForm({
  action,
  initial = EMPTY,
  cancelHref,
  submitLabel,
  locations,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial?: CustomerFormValues;
  locations: LocationOptions;
  cancelHref: string;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const e = state.errors ?? {};
  // หลัง submit ไม่ผ่าน ให้คงค่าที่ผู้ใช้กรอก (form action รีเซ็ตฟอร์มเสมอ)
  const v = state.values;
  const val = (k: keyof CustomerFormValues, init: string) => v?.[k] ?? init;
  // ช่องหลายค่า (เขต/จังหวัด) ส่งกลับมาเป็นข้อความคั่นด้วย ","
  const ids = (k: "regionIds" | "provinceIds", init: string[]) => (v?.[k] === undefined ? init : v[k].split(",").filter(Boolean));
  const formKey = v ? JSON.stringify(v) : "initial";
  // ค่าตอนเปิดฟอร์มครั้งแรก — ใช้ตัดสินว่ากด "ยกเลิก" แล้วต้องถามยืนยันหรือไม่
  const formRef = useRef<HTMLFormElement>(null);
  const snapshot = useRef<string | null>(null);
  useEffect(() => {
    if (formRef.current && snapshot.current === null) snapshot.current = serializeForm(formRef.current);
  }, []);
  const isDirty = () => !!formRef.current && snapshot.current !== null && serializeForm(formRef.current) !== snapshot.current;

  return (
    <form
      key={formKey}
      ref={formRef}
      action={formAction}
      noValidate
      className="flex max-w-[760px] flex-col gap-5 rounded-card border border-border bg-card px-5 py-6 shadow-card sm:px-7"
    >
      <FormMessage message={state.message} />

      <Field id="companyName" label="ชื่อบริษัท / หน่วยงาน" required error={e.companyName}>
        <input
          {...fieldProps("companyName", e.companyName)}
          defaultValue={val("companyName", initial.companyName)}
          required
          maxLength={200}
          autoComplete="organization"
          placeholder="เช่น บริษัท ตัวอย่าง จำกัด"
          className={cn(inputCls, "h-11")}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="taxId" label="เลขประจำตัวผู้เสียภาษี" hint="ตัวเลข 13 หลัก ใส่ขีดหรือไม่ก็ได้" error={e.taxId}>
          <input
            {...fieldProps("taxId", e.taxId, "ตัวเลข 13 หลัก ใส่ขีดหรือไม่ก็ได้")}
            defaultValue={val("taxId", initial.taxId ? formatTaxId(initial.taxId) : "")}
            inputMode="numeric"
            maxLength={20}
            placeholder="0-0000-00000-00-0"
            className={cn(inputCls, "h-11 tabular-nums")}
          />
        </Field>

        <Field id="customerGroup" label="กลุ่มบริษัท" error={e.customerGroup}>
          <FormSelect
            {...fieldProps("customerGroup", e.customerGroup)}
            defaultValue={val("customerGroup", initial.customerGroup ?? "")}
            className={cn(inputCls, "h-11 pr-8")}
          >
            <option value="">— ไม่ระบุ —</option>
            {CUSTOMER_GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </FormSelect>
        </Field>
      </div>

      <Field id="address" label="ที่อยู่" error={e.address}>
        <textarea
          {...fieldProps("address", e.address)}
          defaultValue={val("address", initial.address ?? "")}
          rows={3}
          maxLength={1000}
          autoComplete="street-address"
          className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")}
        />
      </Field>

      <LocationFields
        options={locations}
        initialRegionIds={ids("regionIds", initial.regionIds)}
        initialProvinceIds={ids("provinceIds", initial.provinceIds)}
        errors={{ regionIds: e.regionIds, provinceIds: e.provinceIds }}
      />

      <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-5">
        <CancelButton href={cancelHref} isDirty={isDirty} />
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
