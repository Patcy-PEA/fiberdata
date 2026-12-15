"use client";

import { Paperclip } from "lucide-react";
import Link from "next/link";
import { useActionState, useMemo, useState } from "react";
import { startConnectionFromFile, type ConnectionFormState } from "@/app/(app)/connections/actions";
import { CustomerCombobox } from "@/components/contracts/form/customer-combobox";
import { QuickCustomerSheet } from "@/components/contracts/form/quick-customer-sheet";
import { DatePicker } from "@/components/quotations/date-picker";
import { ACCEPT, FILE_HINT } from "@/components/fiber/file-bits";
import { Field, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import type { ConnectionOptions } from "@/lib/connections/load";
import { cn } from "@/lib/utils";

const field = cn(inputCls, "h-11");

/** เริ่มใบยืนยันจากไฟล์ที่บริษัทกรอกมา — เลือกเขต + บริษัท + แนบไฟล์ แล้วเป็นใบร่าง (กรอกรายการบริการทีหลังได้) */
export function FileStart({ options }: { options: ConnectionOptions }) {
  const [state, run, pending] = useActionState((prev: ConnectionFormState, fd: FormData) => startConnectionFromFile(prev, fd), {});
  const errors = state.errors ?? {};
  const [regionId, setRegionId] = useState("");
  const [provinceName, setProvinceName] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const provinces = useMemo(() => {
    const own = options.provinces.filter((p) => p.regionId === regionId);
    return own.length ? own : options.provinces;
  }, [options.provinces, regionId]);
  const [customers, setCustomers] = useState(options.customers);
  const [customerId, setCustomerId] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickName, setQuickName] = useState("");
  const companyName = customers.find((c) => c.id === customerId)?.companyName ?? "";

  return (
    <form action={run} className="mx-auto flex max-w-[640px] flex-col gap-5" noValidate>
      <input type="hidden" name="regionId" value={regionId} />
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="companyName" value={companyName} />
      <input type="hidden" name="visitDate" value={visitDate} />
      <div className="flex flex-col gap-5 rounded-2xl border border-divider bg-surface p-5 sm:p-8">
        <p className="text-sm text-ink-muted">ใช้เมื่อบริษัทกรอกฟอร์มมาแล้ว — เลือกเขตและบริษัท แล้วแนบไฟล์ ระบบจะสร้างเป็นใบร่าง รายการบริการกรอกเพิ่มในระบบทีหลังได้</p>
        <Field id="regionId" label="การไฟฟ้าส่วนภูมิภาค เขต" required error={errors.regionId}>
          <FormSelect
            id="regionId"
            value={regionId}
            aria-invalid={!!errors.regionId}
            onChange={(e) => {
              setRegionId(e.target.value);
              setProvinceName("");
            }}
            className={field}
          >
            <option value="">เลือกเขต</option>
            {options.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code}
              </option>
            ))}
          </FormSelect>
        </Field>
        <Field id="provinceName" label="จังหวัด" required error={errors.provinceName}>
          <FormSelect id="provinceName" name="provinceName" value={provinceName} aria-invalid={!!errors.provinceName} onChange={(e) => setProvinceName(e.target.value)} className={field}>
            <option value="">เลือกจังหวัด</option>
            {provinces.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </FormSelect>
        </Field>
        <Field id="companyName" label="บริษัท" required error={errors.companyName} hint="พิมพ์ชื่อเพื่อค้นหาบริษัทในระบบ หรือเลือก “+ เพิ่มบริษัทใหม่”">
          <CustomerCombobox
            id="companyName"
            customers={customers}
            value={customerId}
            invalid={!!errors.companyName}
            onChange={setCustomerId}
            onCreate={(name) => {
              setQuickName(name);
              setQuickOpen(true);
            }}
          />
        </Field>
        <Field id="repName" label="ผู้แทนบริษัท" required error={errors.repName}>
          <input id="repName" name="repName" className={field} aria-invalid={!!errors.repName} />
        </Field>
        <Field id="repPhone" label="โทร" error={errors.repPhone}>
          <input id="repPhone" name="repPhone" inputMode="tel" className={field} />
        </Field>
        <Field id="visitDate" label="วันที่เข้าพื้นที่ของ กฟภ." required error={errors.visitDate}>
          <DatePicker value={visitDate} onChange={setVisitDate} labelledBy="lbl-visit-file" />
        </Field>
        <Field id="file" label="ไฟล์ที่บริษัทกรอกมา" required error={errors.file} hint={`${FILE_HINT} · เลือกได้หลายไฟล์`}>
          <input id="file" name="file" type="file" multiple accept={ACCEPT} aria-invalid={!!errors.file} className={cn(inputCls, "h-auto py-2.5 file:mr-3 file:rounded-md file:border-0 file:bg-brand-purple-soft file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary")} />
        </Field>
        <FormMessage message={state.message} />
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Link href="/connections/new" className={buttonVariants({ variant: "outline", size: "lg" })}>
            ย้อนกลับ
          </Link>
          <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
            <Paperclip aria-hidden="true" /> {pending ? "กำลังบันทึก…" : "บันทึกเป็นร่าง"}
          </button>
        </div>
      </div>
      <QuickCustomerSheet
        open={quickOpen}
        initialName={quickName}
        customers={customers}
        locations={options.locations}
        onClose={() => setQuickOpen(false)}
        onCreated={(c) => {
          setCustomers((cs) => [...cs.filter((x) => x.id !== c.id), c].sort((a, b) => a.companyName.localeCompare(b.companyName, "th")));
          setCustomerId(c.id);
          setQuickOpen(false);
        }}
      />
    </form>
  );
}
