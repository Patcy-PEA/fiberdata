"use client";

import { FormSelect } from "@/components/ui/form-select";
import { Pencil } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { updateContractHeader, type HeaderFormState } from "@/app/(app)/contracts/actions";
import { CustomerCombobox } from "@/components/contracts/form/customer-combobox";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { MultiPick } from "@/components/customers/multi-pick";
import { panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { GuaranteeType } from "@/generated/prisma/enums";
import { GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import { cn } from "@/lib/utils";

export type HeaderValues = {
  contractNo: string;
  customerId: string;
  guaranteeType: GuaranteeType | "";
  regionIds: string[];
  autoRenewYears: string;
  paymentDays: string;
  note: string;
};

const field = cn(inputCls, "h-11");

/**
 * ปุ่ม "แก้ไข" ในหัวสัญญา → แผงแก้ข้อมูลหัวสัญญา (กบท., ทุกสัญญา)
 * ไม่แตะฉบับ/รายการบริการ · ไม่ต้องระบุเหตุผล — ประวัติเก็บค่าเดิม/ค่าใหม่ทุกช่อง
 */
export function HeaderEdit({
  contractId,
  initial,
  customers,
  regions,
  partnerIds,
}: {
  contractId: string;
  initial: HeaderValues;
  customers: { id: string; companyName: string }[];
  regions: { id: string; code: string; office: string }[];
  /** บริษัทในกลุ่มใช้ร่วมของสัญญานี้ — เป็นบริษัทหลักไม่ได้ */
  partnerIds: string[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={buttonVariants({ variant: "outline", size: "sm" })}>
        <Pencil aria-hidden="true" /> แก้ไข
      </button>
      <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={initial.contractNo} title="แก้ไขข้อมูลสัญญา">
        {open && <HeaderForm contractId={contractId} initial={initial} customers={customers} regions={regions} partnerIds={partnerIds} onDone={() => setOpen(false)} />}
      </SidePanel>
    </>
  );
}

function HeaderForm({
  contractId,
  initial,
  customers,
  regions,
  partnerIds,
  onDone,
}: {
  contractId: string;
  initial: HeaderValues;
  customers: { id: string; companyName: string }[];
  regions: { id: string; code: string; office: string }[];
  partnerIds: string[];
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<HeaderFormState, FormData>(updateContractHeader.bind(null, contractId), {});
  const [v, setV] = useState(initial);
  const e = state.errors ?? {};
  const set = (k: Exclude<keyof HeaderValues, "regionIds">) => (x: { target: { value: string } }) => setV({ ...v, [k]: x.target.value });

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form action={formAction} noValidate className="flex min-h-0 flex-1 flex-col">
      <input type="hidden" name="customerId" value={v.customerId} />
      <input type="hidden" name="paymentDays" value={v.paymentDays} />
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm text-ink-muted">แก้เฉพาะข้อมูลหัวสัญญา — รายการบริการ ระยะเวลา และหลักประกันแก้ที่ปุ่ม “แก้ไข” ของฉบับ</p>
        <Field id="contractNo" label="เลขที่สัญญา" required hint="เช่น บ.2/2569" error={e.contractNo}>
          <input {...fieldProps("contractNo", e.contractNo)} name="contractNo" value={v.contractNo} onChange={set("contractNo")} maxLength={30} className={field} />
        </Field>
        <Field id="customerId" label="บริษัท" required error={e.customerId}>
          <CustomerCombobox
            id="customerId"
            customers={customers}
            value={v.customerId}
            onChange={(customerId) => setV({ ...v, customerId })}
            exclude={partnerIds}
            invalid={!!e.customerId}
            describedBy={e.customerId ? "customerId-error" : undefined}
          />
        </Field>
        <Field id="regionIds" label="เขต (กฟภ.)" hint="เลือกได้หลายเขต · ไม่ระบุ = ตามช่วงสาย" error={e.regionIds}>
          <MultiPick
            id="regionIds"
            name="regionIds"
            options={regions.map((r) => ({ id: r.id, label: `${r.code} ${r.office}` }))}
            value={v.regionIds}
            onChange={(regionIds) => setV({ ...v, regionIds })}
            addLabel="+ เพิ่มเขต"
            invalid={!!e.regionIds}
            describedBy={e.regionIds ? "regionIds-error" : "regionIds-hint"}
            className="h-11"
          />
        </Field>
        <Field id="guaranteeType" label="ประเภทหลักประกัน" error={e.guaranteeType}>
          <FormSelect {...fieldProps("guaranteeType", e.guaranteeType)} name="guaranteeType" value={v.guaranteeType} onChange={set("guaranteeType")} className={cn(field, "pr-8")}>
            <option value="">— ไม่ระบุ —</option>
            {Object.entries(GUARANTEE_TYPE_LABEL).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </FormSelect>
        </Field>
        <Field id="autoRenewYears" label="ต่ออายุอัตโนมัติ (ปี)" error={e.autoRenewYears}>
          <input
            {...fieldProps("autoRenewYears", e.autoRenewYears)}
            name="autoRenewYears"
            value={v.autoRenewYears}
            onChange={set("autoRenewYears")}
            inputMode="numeric"
            className={cn(field, "tabular-nums")}
          />
        </Field>
        <Field id="note" label="หมายเหตุ" error={e.note}>
          <textarea {...fieldProps("note", e.note)} name="note" value={v.note} onChange={set("note")} rows={3} maxLength={1000} className={cn(inputCls, "min-h-20 py-2.5")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}
