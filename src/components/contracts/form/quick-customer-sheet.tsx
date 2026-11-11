"use client";

import { useState, useTransition } from "react";
import { quickCreateCustomer } from "@/app/(app)/contracts/customer-actions";
import { Field, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { similarCompanyName } from "@/lib/contracts/routes";
import { CUSTOMER_GROUPS } from "@/lib/customers/labels";
import { cn } from "@/lib/utils";

type Customer = { id: string; companyName: string };
type Props = { open: boolean; initialName: string; customers: Customer[]; onClose: () => void; onCreated: (c: Customer) => void };
const field = cn(inputCls, "h-11");

/** เพิ่มคู่สัญญาที่ยังไม่มีในระบบจากฟอร์มสัญญา — ไม่ออกจากหน้า ข้อมูลที่กรอกค้างอยู่ไม่หาย */
export function QuickCustomerSheet({ open, ...rest }: Props) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && rest.onClose()}>
      <SheetContent side="right" className="data-[side=right]:w-full data-[side=right]:sm:max-w-[440px]">
        {/* mount เฉพาะตอนเปิด = ฟอร์มใหม่ทุกครั้ง ค่าเก่าไม่ค้าง */}
        {open && <SheetBody {...rest} />}
      </SheetContent>
    </Sheet>
  );
}

function SheetBody({ initialName, customers, onClose, onCreated }: Omit<Props, "open">) {
  const [companyName, setCompanyName] = useState(initialName);
  const [taxId, setTaxId] = useState("");
  const [customerGroup, setCustomerGroup] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [pending, start] = useTransition();

  const similar = companyName.trim() ? customers.find((c) => similarCompanyName(c.companyName, companyName)) : undefined;

  const submit = () => {
    if (similar && !confirmed) {
      setErrors({ companyName: "ติ๊กยืนยันว่าเป็นคนละบริษัทกับที่มีอยู่ก่อนบันทึก" });
      return;
    }
    start(async () => {
      const r = await quickCreateCustomer({ companyName, taxId, customerGroup });
      if ("errors" in r) setErrors(r.errors);
      else onCreated(r.customer);
    });
  };

  return (
    <>
      <SheetHeader className="px-5 pt-5">
        <SheetTitle className="text-lg font-semibold">เพิ่มคู่สัญญาใหม่</SheetTitle>
        <SheetDescription className="text-sm text-ink-muted">กรอกเท่าที่จำเป็น ที่อยู่และผู้ประสานงานเติมทีหลังได้ที่หน้าคู่สัญญา</SheetDescription>
      </SheetHeader>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5">
        <Field id="qc-companyName" label="ชื่อบริษัท" required error={errors.companyName}>
          <input
            id="qc-companyName"
            value={companyName}
            onChange={(e) => {
              setCompanyName(e.target.value);
              setConfirmed(false);
            }}
            maxLength={200}
            aria-invalid={errors.companyName ? true : undefined}
            aria-describedby={errors.companyName ? "qc-companyName-error" : undefined}
            className={field}
          />
        </Field>
        {similar && (
          <div role="alert" className="flex flex-col gap-2 rounded-control border border-brand-gold bg-brand-gold/10 px-3.5 py-3 text-sm text-ink">
            <p>มีคู่สัญญาชื่อใกล้เคียง: {similar.companyName}</p>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="size-4 accent-primary" />
              เป็นคนละบริษัท ต้องการเพิ่มใหม่
            </label>
          </div>
        )}
        <Field id="qc-taxId" label="เลขประจำตัวผู้เสียภาษี" hint="13 หลัก (ไม่ใส่ก็ได้)" error={errors.taxId}>
          <input
            id="qc-taxId"
            value={taxId}
            onChange={(e) => setTaxId(e.target.value)}
            inputMode="numeric"
            aria-invalid={errors.taxId ? true : undefined}
            aria-describedby={errors.taxId ? "qc-taxId-error" : "qc-taxId-hint"}
            className={cn(field, "tabular-nums")}
          />
        </Field>
        <Field id="qc-customerGroup" label="กลุ่มคู่สัญญา" error={errors.customerGroup}>
          <select id="qc-customerGroup" value={customerGroup} onChange={(e) => setCustomerGroup(e.target.value)} className={cn(field, "pr-8")}>
            <option value="">— ไม่ระบุ —</option>
            {CUSTOMER_GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="flex justify-end gap-2 border-t border-divider px-5 py-4">
        <button type="button" onClick={onClose} className={buttonVariants({ variant: "outline", size: "lg" })}>
          ยกเลิก
        </button>
        <button type="button" onClick={submit} disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึกคู่สัญญา"}
        </button>
      </div>
    </>
  );
}
