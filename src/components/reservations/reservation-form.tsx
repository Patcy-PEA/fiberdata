"use client";

import { useActionState, useEffect, useState, type ReactNode } from "react";
import type { FormState } from "@/app/(app)/reservations/actions";
import { CustomerCombobox } from "@/components/contracts/form/customer-combobox";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { ACCEPT, FILE_HINT } from "@/components/fiber/file-bits";
import { keepValues, panelBody, panelFooter } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { ORG_KIND_LABEL } from "@/lib/reservations/labels";
import type { ReservationInput } from "@/lib/reservations/validate";
import { cn } from "@/lib/utils";
import { BeDateInput } from "./be-date-input";

type Customers = { id: string; companyName: string }[];

/** ฟอร์มผู้ขอจอง (ใช้ทั้งจองใหม่และแก้รายละเอียด) — itemsText = รายการที่จอง (แสดงอย่างเดียว) */
export function ReservationForm({
  action,
  customers,
  initial,
  itemsText,
  submitLabel,
  onDone,
  header,
  withFiles = false,
  observed = false,
  children,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  customers: Customers;
  initial?: Partial<ReservationInput>;
  itemsText?: string;
  submitLabel: string;
  onDone: () => void;
  /** แสดงช่องแนบเอกสาร (ตอนสร้างใบจอง — แนบได้หลายไฟล์ ไม่บังคับ) */
  withFiles?: boolean;
  /** บันทึกว่าหน่วยงานภายนอกใช้อยู่แล้ว — ล็อกเป็นหน่วยงานภายนอก และเปลี่ยนป้ายชื่อช่องให้ตรงความหมาย */
  observed?: boolean;
  /** ส่วนบนของแผง (เช่น ข้อมูล core + ตัวเลือกสถานะ) — แสดงก่อนช่องกรอก */
  header?: ReactNode;
  /** hidden input เพิ่มเติม (เช่น cores) */
  children?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const e = state.errors ?? {};
  const [orgKind, setOrgKind] = useState<ReservationInput["orgKind"]>(observed ? "EXTERNAL" : (initial?.orgKind ?? "INTERNAL"));
  const [customerId, setCustomerId] = useState(initial?.customerId ?? "");
  const [orgName, setOrgName] = useState(initial?.orgName ?? "");
  const customer = orgKind === "EXTERNAL" ? customers.find((c) => c.id === customerId) : undefined;

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      {children}
      <div className={panelBody}>
        {header}
        {/* เลข core/port ไม่มีช่องแก้ในฟอร์มนี้ — ข้อผิดพลาดของมันแสดงเป็นข้อความรวม */}
        <FormMessage message={state.message ?? e.cores ?? e.ports} />
        {itemsText && <p className="text-sm break-words text-ink-muted">{itemsText}</p>}
        <Field id="requesterName" label={observed ? "ชื่อผู้บันทึก" : "ชื่อผู้ขอจอง"} required error={e.requesterName}>
          <input {...fieldProps("requesterName", e.requesterName)} defaultValue={initial?.requesterName ?? ""} maxLength={200} autoComplete="off" className={cn(inputCls, "h-11")} />
        </Field>
        <Field id="phone" label="เบอร์ติดต่อ (ไม่บังคับ)" error={e.phone}>
          <input {...fieldProps("phone", e.phone)} type="tel" defaultValue={initial?.phone ?? ""} maxLength={30} autoComplete="off" className={cn(inputCls, "h-11")} />
        </Field>
        {observed && <input type="hidden" name="orgKind" value="EXTERNAL" />}
        <fieldset className={cn("flex flex-col gap-1.5", observed && "hidden")} aria-describedby={e.orgKind ? "orgKind-error" : undefined}>
          <legend className="mb-1.5 text-sm font-medium">
            หน่วยงานที่ใช้งาน
            <span className="text-danger" aria-hidden="true">
              {" "}
              *
            </span>
          </legend>
          <div className="flex gap-2">
            {(["INTERNAL", "EXTERNAL"] as const).map((k) => (
              <label
                key={k}
                className="flex h-11 flex-1 cursor-pointer items-center gap-2 rounded-control border border-input bg-surface px-3.5 text-base has-checked:border-primary has-checked:bg-brand-purple-tint has-focus-visible:ring-2 has-focus-visible:ring-ring/40"
              >
                <input type="radio" name={observed ? undefined : "orgKind"} value={k} checked={orgKind === k} onChange={() => setOrgKind(k)} className="size-4 accent-primary" />
                {ORG_KIND_LABEL[k]}
              </label>
            ))}
          </div>
          {e.orgKind && (
            <p id="orgKind-error" className="text-sm text-danger">
              {e.orgKind}
            </p>
          )}
        </fieldset>
        {orgKind === "EXTERNAL" && (
          <Field id="customerId" label="คู่สัญญา (พิมพ์ค้นหา)" error={e.customerId}>
            <input type="hidden" name="customerId" value={customerId} />
            <CustomerCombobox
              id="customerId"
              customers={customers}
              value={customerId}
              onChange={setCustomerId}
              onCreate={(typed) => {
                setCustomerId("");
                setOrgName(typed);
              }}
              invalid={!!e.customerId}
              createText={(t) => (t ? `ใช้ชื่อ “${t}” (ไม่ใช่คู่สัญญาเดิม)` : "ไม่ใช่คู่สัญญาเดิม — พิมพ์ชื่อเอง")}
            />
          </Field>
        )}
        <Field id="orgName" label="ชื่อหน่วยงาน" required error={e.orgName}>
          {/* ช่องที่ disabled ไม่ถูกส่งไปกับฟอร์ม — ส่งชื่อคู่สัญญาผ่าน hidden input (server ใช้ชื่อจากคู่สัญญาอยู่แล้ว) */}
          {customer && <input type="hidden" name="orgName" value={customer.companyName} />}
          <input
            {...fieldProps("orgName", e.orgName)}
            name={customer ? undefined : "orgName"}
            value={customer ? customer.companyName : orgName}
            onChange={(x) => setOrgName(x.target.value)}
            disabled={!!customer}
            maxLength={200}
            autoComplete="off"
            className={cn(inputCls, "h-11 disabled:cursor-not-allowed disabled:bg-muted disabled:text-ink-muted")}
          />
        </Field>
        {withFiles && (
          <Field id="files" label={observed ? "หลักฐานแนบ (ไม่บังคับ)" : "เอกสารแนบ (ไม่บังคับ)"} hint={FILE_HINT} error={e.files}>
            <input
              {...fieldProps("files", e.files, FILE_HINT)}
              type="file"
              multiple
              accept={ACCEPT}
              className={cn(inputCls, "h-auto py-2.5 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-purple-tint file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary")}
            />
          </Field>
        )}
        {observed && !initial && (
          <>
            <Field id="usedSince" label="วันที่ใช้งาน" required error={e.usedSince}>
              <BeDateInput id="usedSince" name="usedSince" />
            </Field>
            <p className="-mt-2 text-xs text-ink-muted">วันที่บริษัทเริ่มใช้งาน — ว/ด/ปปปป (พ.ศ.)</p>
          </>
        )}
        <Field id="reason" label={observed ? "รายละเอียดที่พบ (ไม่บังคับ)" : "เหตุผลการจอง"} required={!observed} error={e.reason}>
          <textarea {...fieldProps("reason", e.reason)} defaultValue={initial?.reason ?? ""} rows={3} maxLength={500} className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : submitLabel}
        </button>
      </div>
    </form>
  );
}
