"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useState, useTransition } from "react";
import { quickCreateCustomer } from "@/app/(app)/contracts/customer-actions";
import { Field, inputCls } from "@/components/customers/form-bits";
import { MultiPick } from "@/components/customers/multi-pick";
import { buttonVariants } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { similarCompanyName } from "@/lib/contracts/routes";
import { CUSTOMER_GROUPS } from "@/lib/customers/labels";
import type { LocationOptions } from "@/lib/customers/load";
import { cn } from "@/lib/utils";

type Customer = { id: string; companyName: string; regionIds?: string[] };
type Props = { open: boolean; initialName: string; customers: Customer[]; locations: LocationOptions; onClose: () => void; onCreated: (c: Customer) => void };
const TAX_HINT = "ตัวเลข 13 หลัก ใส่ขีดหรือไม่ก็ได้";
const REGION_HINT = "ถ้าไม่ระบุ ระบบใช้เขต/จังหวัดจากเส้นทาง Fiber ในสัญญา";
const field = cn(inputCls, "h-11");

/** เพิ่มบริษัทที่ยังไม่มีในระบบจากฟอร์มสัญญา — ไม่ออกจากหน้า ข้อมูลที่กรอกค้างอยู่ไม่หาย */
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

function SheetBody({ initialName, customers, locations, onClose, onCreated }: Omit<Props, "open">) {
  const [companyName, setCompanyName] = useState(initialName);
  const [taxId, setTaxId] = useState("");
  const [customerGroup, setCustomerGroup] = useState("");
  const [address, setAddress] = useState("");
  const [regionIds, setRegionIds] = useState<string[]>([]);
  const [provinceIds, setProvinceIds] = useState<string[]>([]);
  // เลือกเขตแล้ว → เหลือเฉพาะจังหวัดในเขตที่เลือก (พฤติกรรมเดียวกับหน้าเพิ่มบริษัท)
  const provinces = regionIds.length ? locations.provinces.filter((p) => p.regionIds.some((r) => regionIds.includes(r)) || provinceIds.includes(p.id)) : locations.provinces;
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
      const r = await quickCreateCustomer({ companyName, taxId, customerGroup, address, regionIds, provinceIds });
      if ("errors" in r) setErrors(r.errors);
      else onCreated(r.customer);
    });
  };

  return (
    <>
      <SheetHeader className="px-5 pt-5">
        <SheetTitle className="text-lg font-semibold">เพิ่มบริษัทใหม่</SheetTitle>
        <SheetDescription className="text-sm text-ink-muted">บันทึกข้อมูลบริษัท แล้วเพิ่มผู้ประสานงานได้ที่หน้าบริษัท</SheetDescription>
      </SheetHeader>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5">
        <Field id="qc-companyName" label="ชื่อบริษัท / หน่วยงาน" required error={errors.companyName}>
          <input
            id="qc-companyName"
            value={companyName}
            onChange={(e) => {
              setCompanyName(e.target.value);
              setConfirmed(false);
            }}
            maxLength={200}
            autoComplete="organization"
            placeholder="เช่น บริษัท ตัวอย่าง จำกัด"
            aria-invalid={errors.companyName ? true : undefined}
            aria-describedby={errors.companyName ? "qc-companyName-error" : undefined}
            className={field}
          />
        </Field>
        {similar && (
          <div role="alert" className="flex flex-col gap-2 rounded-control border border-brand-gold bg-brand-gold/10 px-3.5 py-3 text-sm text-ink">
            <p>มีบริษัทชื่อใกล้เคียง: {similar.companyName}</p>
            <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
              <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="size-4 accent-primary" />
              เป็นคนละบริษัท ต้องการเพิ่มใหม่
            </label>
          </div>
        )}
        <Field id="qc-taxId" label="เลขประจำตัวผู้เสียภาษี" hint={TAX_HINT} error={errors.taxId}>
          <input
            id="qc-taxId"
            value={taxId}
            onChange={(e) => setTaxId(e.target.value)}
            inputMode="numeric"
            maxLength={20}
            placeholder="0-0000-00000-00-0"
            aria-invalid={errors.taxId ? true : undefined}
            aria-describedby={errors.taxId ? "qc-taxId-error" : "qc-taxId-hint"}
            className={cn(field, "tabular-nums")}
          />
        </Field>
        <Field id="qc-customerGroup" label="กลุ่มบริษัท" error={errors.customerGroup}>
          <FormSelect id="qc-customerGroup" value={customerGroup} onChange={(e) => setCustomerGroup(e.target.value)} className={cn(field, "pr-8")}>
            <option value="">— ไม่ระบุ —</option>
            {CUSTOMER_GROUPS.map((g) => (
              <option key={g.value} value={g.value}>
                {g.label}
              </option>
            ))}
          </FormSelect>
        </Field>
        <Field id="qc-address" label="ที่อยู่" error={errors.address}>
          <textarea
            id="qc-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            rows={3}
            maxLength={1000}
            autoComplete="street-address"
            aria-invalid={errors.address ? true : undefined}
            aria-describedby={errors.address ? "qc-address-error" : undefined}
            className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")}
          />
        </Field>
        <Field id="qc-regionIds" label="เขต" hint={REGION_HINT} error={errors.regionIds}>
          <MultiPick
            id="qc-regionIds"
            options={locations.regions.map((r) => ({ id: r.id, label: `${r.code} ${r.office}` }))}
            value={regionIds}
            onChange={setRegionIds}
            addLabel="+ เพิ่มเขต"
            invalid={!!errors.regionIds}
            describedBy={errors.regionIds ? "qc-regionIds-error" : "qc-regionIds-hint"}
            className="h-11"
          />
        </Field>
        <Field id="qc-provinceIds" label="จังหวัด" error={errors.provinceIds}>
          <MultiPick
            id="qc-provinceIds"
            options={provinces.map((p) => ({ id: p.id, label: p.name }))}
            value={provinceIds}
            onChange={(next) => {
              setProvinceIds(next);
              // เพิ่มจังหวัดตอนยังไม่ได้เลือกเขต → เพิ่มเขตปริยายของจังหวัดให้
              const added = locations.provinces.find((p) => next.includes(p.id) && !provinceIds.includes(p.id));
              if (added && !regionIds.length) setRegionIds([added.defaultRegionId]);
            }}
            addLabel="+ เพิ่มจังหวัด"
            invalid={!!errors.provinceIds}
            describedBy={errors.provinceIds ? "qc-provinceIds-error" : undefined}
            className="h-11"
          />
        </Field>
      </div>
      <div className="flex justify-end gap-2 border-t border-divider px-5 py-4">
        <button type="button" onClick={onClose} className={buttonVariants({ variant: "outline", size: "lg" })}>
          ยกเลิก
        </button>
        <button type="button" onClick={submit} disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึกบริษัท"}
        </button>
      </div>
    </>
  );
}
