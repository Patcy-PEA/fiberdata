"use client";

import { useState, useTransition, type FormEvent } from "react";
import { quickCreateSite } from "@/app/(app)/contracts/site-actions";
import { Field, fieldProps, inputCls } from "@/components/customers/form-bits";
import { LocationFields } from "@/components/fiber/segment-form";
import { panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import type { SegmentFormOptions } from "@/lib/fiber/load";
import type { FieldErrors } from "@/lib/sites/validate";
import { cn } from "@/lib/utils";

type Props = { open: boolean; initialName: string; siteOptions: SegmentFormOptions; onClose: () => void; onCreated: (name: string) => void };

const NAME_HINT = "ชื่อเดียวกับที่กรอกในรายการบริการ “สถานที่” ของสัญญา";
const MAP_HINT = "ใส่พิกัด เช่น 14.9930, 103.1029 หรือวางลิงก์จาก Google Maps";
const field = cn(inputCls, "h-11");

/** เพิ่มสถานที่ที่ยังไม่มีในทะเบียนจากฟอร์มสัญญา — หน้าตาและช่องเหมือนแผงเพิ่มสถานที่ในหน้าสถานที่ */
export function QuickSiteSheet({ open, ...rest }: Props) {
  return (
    <SidePanel open={open} onClose={rest.onClose} title="เพิ่มสถานที่">
      {/* mount เฉพาะตอนเปิด = ฟอร์มใหม่ทุกครั้ง */}
      {open && <SiteBody {...rest} />}
    </SidePanel>
  );
}

function SiteBody({ initialName, siteOptions, onClose, onCreated }: Omit<Props, "open">) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [pending, start] = useTransition();

  // ค่าอ่านจากฟอร์ม (ไม่ใช้ form action) — ผลไม่ผ่านแล้วค่าที่กรอกไว้ยังอยู่
  const onSubmit = (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    const input = Object.fromEntries([...new FormData(ev.currentTarget).entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]));
    start(async () => {
      const r = await quickCreateSite(input);
      if ("errors" in r) setErrors(r.errors);
      else onCreated(r.site.name);
    });
  };

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <Field id="name" label="ชื่อสถานที่" required hint={NAME_HINT} error={errors.name}>
          <input
            {...fieldProps("name", errors.name, NAME_HINT)}
            defaultValue={initialName}
            required
            maxLength={200}
            placeholder="เช่น สฟฟ.ตัวอย่าง 1"
            className={field}
          />
        </Field>
        {/* แผงกว้าง 440px — เรียงจังหวัด/อำเภอ/เขตทีละแถว */}
        <div className="[&>div]:grid-cols-1 [&>div]:sm:grid-cols-1">
          <LocationFields
            options={siteOptions}
            initialRegionId=""
            initialProvince=""
            initialDistrict=""
            errors={{ regionId: errors.regionId, province: errors.province, district: errors.district }}
          />
        </div>
        <Field id="map" label="Google Map" hint={MAP_HINT} error={errors.map}>
          <input {...fieldProps("map", errors.map, MAP_HINT)} maxLength={2000} inputMode="url" placeholder="14.9930, 103.1029" className={field} />
        </Field>
      </div>
      <div className={panelFooter}>
        <button type="button" onClick={onClose} className={buttonVariants({ variant: "outline", size: "lg" })}>
          ยกเลิก
        </button>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "เพิ่มสถานที่"}
        </button>
      </div>
    </form>
  );
}
