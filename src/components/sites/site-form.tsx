"use client";

import { Pencil, Plus } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { createSite, type FormState, updateSite } from "@/app/(app)/sites/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { LocationFields } from "@/components/fiber/segment-form";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { SegmentFormOptions } from "@/lib/fiber/load";
import { cn } from "@/lib/utils";

export type SiteFormValues = { name: string; regionId: string | null; province: string | null; district: string | null; map: string };

const MAP_HINT = "ใส่พิกัด เช่น 14.9930, 103.1029 หรือวางลิงก์จาก Google Maps";

/** ปุ่ม + แผงฟอร์มสถานที่: ไม่มี siteId = เพิ่มสถานที่ใหม่ */
export function SiteFormButton({ siteId, initial, options }: { siteId?: string; initial?: SiteFormValues; options: SegmentFormOptions }) {
  const [open, setOpen] = useState(false);
  const editing = !!siteId;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ size: "lg" })}>
        {editing ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />} {editing ? "แก้ไขข้อมูลสถานที่" : "เพิ่มสถานที่"}
      </button>
      <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={initial?.name} title={editing ? "แก้ไขข้อมูลสถานที่" : "เพิ่มสถานที่"}>
        {open && <SiteForm siteId={siteId} initial={initial} options={options} onDone={() => setOpen(false)} />}
      </SidePanel>
    </>
  );
}

function SiteForm({ siteId, initial, options, onDone }: { siteId?: string; initial?: SiteFormValues; options: SegmentFormOptions; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(siteId ? updateSite.bind(null, siteId) : createSite, {});
  const e = state.errors ?? {};

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <Field id="name" label="ชื่อสถานที่" required hint="ชื่อเดียวกับที่กรอกในรายการบริการ “สถานที่” ของสัญญา" error={e.name}>
          <input
            {...fieldProps("name", e.name, "ชื่อเดียวกับที่กรอกในรายการบริการ “สถานที่” ของสัญญา")}
            defaultValue={initial?.name ?? ""}
            required
            maxLength={200}
            placeholder="เช่น สฟฟ.ตัวอย่าง 1"
            className={cn(inputCls, "h-11")}
          />
        </Field>
        {/* แผงกว้าง 440px — เรียงจังหวัด/อำเภอ/เขตทีละแถว */}
        <div className="[&>div]:grid-cols-1 [&>div]:sm:grid-cols-1">
          <LocationFields
            options={options}
            initialRegionId={initial?.regionId ?? ""}
            initialProvince={initial?.province ?? ""}
            initialDistrict={initial?.district ?? ""}
            errors={{ regionId: e.regionId, province: e.province, district: e.district }}
          />
        </div>
        <Field id="map" label="Google Map" hint={MAP_HINT} error={e.map}>
          <input {...fieldProps("map", e.map, MAP_HINT)} defaultValue={initial?.map ?? ""} maxLength={2000} inputMode="url" placeholder="14.9930, 103.1029" className={cn(inputCls, "h-11")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : siteId ? "บันทึก" : "เพิ่มสถานที่"}
        </button>
      </div>
    </form>
  );
}
