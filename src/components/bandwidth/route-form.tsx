"use client";

import { Pencil, Plus } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { createRoute, type FormState, updateRoute } from "@/app/(app)/bandwidth/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { RouteFormOptions } from "@/lib/bandwidth/load-routes";
import { cn } from "@/lib/utils";

export type RouteFormValues = {
  origin: string;
  destination: string | null;
  originSiteId: string | null;
  destinationSiteId: string | null;
  regionId: string | null;
  province: string | null;
  district: string | null;
  note: string | null;
};

const choice =
  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-input bg-surface px-3.5 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";

/** ปุ่ม + แผงฟอร์มเส้นทาง: ไม่มี routeId = เพิ่มเส้นทางใหม่ (สำเร็จแล้วไปหน้าเส้นทาง), มี routeId = แก้ไข */
export function RouteFormButton({ routeId, initial, options }: { routeId?: string; initial?: RouteFormValues; options: RouteFormOptions }) {
  const [open, setOpen] = useState(false);
  const editing = !!routeId;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ size: "lg" })}>
        {editing ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />} {editing ? "แก้ไขเส้นทาง" : "เพิ่มเส้นทาง"}
      </button>
      <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={initial?.origin} title={editing ? "แก้ไขเส้นทาง" : "เพิ่มเส้นทาง Bandwidth"}>
        {open && <RouteForm routeId={routeId} initial={initial} options={options} onDone={() => setOpen(false)} />}
      </SidePanel>
    </>
  );
}

function SiteSelect({ id, label, defaultValue, error, options }: { id: string; label: string; defaultValue: string; error?: string; options: RouteFormOptions["sites"] }) {
  return (
    <Field id={id} label={label} error={error}>
      <select {...fieldProps(id, error)} defaultValue={defaultValue} className={cn(inputCls, "h-11 pr-8")}>
        <option value="">— ไม่ผูกสถานที่ —</option>
        {options.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

function RouteForm({ routeId, initial, options, onDone }: { routeId?: string; initial?: RouteFormValues; options: RouteFormOptions; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(routeId ? updateRoute.bind(null, routeId) : createRoute, {});
  const e = state.errors ?? {};
  const [two, setTwo] = useState(!!initial?.destination);

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={cn(panelBody, "[&>*]:shrink-0")}>
        <FormMessage message={state.message} />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">ลักษณะเส้นทาง</legend>
          <div className="grid gap-2">
            {[
              [false, "จุดเดียว"],
              [true, "ต้นทาง → ปลายทาง"],
            ].map(([v, label]) => (
              <label key={String(v)} className={choice}>
                <input type="radio" name="mode" value={v ? "pair" : "single"} checked={two === v} onChange={() => setTwo(v as boolean)} className="accent-primary" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <Field id="origin" label={two ? "ต้นทาง" : "ชื่อจุด"} required error={e.origin}>
          <input {...fieldProps("origin", e.origin)} defaultValue={initial?.origin ?? ""} required maxLength={200} placeholder="เช่น สฟฟ. … (ตัวอย่าง)" className={cn(inputCls, "h-11")} />
        </Field>
        <SiteSelect id="originSiteId" label={two ? "สถานที่ต้นทาง" : "สถานที่"} defaultValue={initial?.originSiteId ?? ""} error={e.originSiteId} options={options.sites} />

        {two && (
          <>
            <Field id="destination" label="ปลายทาง" required error={e.destination}>
              <input {...fieldProps("destination", e.destination)} defaultValue={initial?.destination ?? ""} required maxLength={200} placeholder="เช่น สำนักงาน … (ตัวอย่าง)" className={cn(inputCls, "h-11")} />
            </Field>
            <SiteSelect id="destinationSiteId" label="สถานที่ปลายทาง" defaultValue={initial?.destinationSiteId ?? ""} error={e.destinationSiteId} options={options.sites} />
          </>
        )}

        <Field id="regionId" label="เขต (กฟภ.)" error={e.regionId}>
          <select {...fieldProps("regionId", e.regionId)} defaultValue={initial?.regionId ?? ""} className={cn(inputCls, "h-11 pr-8")}>
            <option value="">— ไม่ระบุ —</option>
            {options.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} {r.office}
              </option>
            ))}
          </select>
        </Field>
        <Field id="province" label="จังหวัด" error={e.province}>
          <input {...fieldProps("province", e.province)} defaultValue={initial?.province ?? ""} maxLength={100} className={cn(inputCls, "h-11")} />
        </Field>
        <Field id="district" label="อำเภอ" error={e.district}>
          <input {...fieldProps("district", e.district)} defaultValue={initial?.district ?? ""} maxLength={100} className={cn(inputCls, "h-11")} />
        </Field>
        <Field id="note" label="หมายเหตุ" error={e.note}>
          <textarea {...fieldProps("note", e.note)} defaultValue={initial?.note ?? ""} rows={3} maxLength={500} className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : routeId ? "บันทึก" : "เพิ่มเส้นทาง"}
        </button>
      </div>
    </form>
  );
}
