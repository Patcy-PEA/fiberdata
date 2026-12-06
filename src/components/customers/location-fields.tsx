"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useState } from "react";
import type { LocationOptions } from "@/lib/customers/load";
import { cn } from "@/lib/utils";
import { Field, fieldProps, inputCls } from "./form-bits";

const HINT = "ถ้าไม่ระบุ ระบบใช้เขต/จังหวัดจากเส้นทาง Fiber ในสัญญา";

/**
 * เขต + จังหวัดของบริษัท (ไม่บังคับ)
 * - เลือกเขต → รายการจังหวัดเหลือเฉพาะจังหวัดในเขตนั้น (รวมจังหวัดที่บางอำเภออยู่เขตนั้น ถ้ามี)
 * - เลือกจังหวัดก่อน → ตั้งเขตเป็นเขตปริยายของจังหวัดให้อัตโนมัติ (เปลี่ยนเองได้)
 */
export function LocationFields({
  options,
  initialRegionId,
  initialProvinceId,
  errors,
}: {
  options: LocationOptions;
  initialRegionId: string;
  initialProvinceId: string;
  errors: { regionId?: string; provinceId?: string };
}) {
  const [regionId, setRegionId] = useState(initialRegionId);
  const [provinceId, setProvinceId] = useState(initialProvinceId);
  const provinces = regionId ? options.provinces.filter((p) => p.regionIds.includes(regionId) || p.id === provinceId) : options.provinces;

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id="regionId" label="เขต" hint={HINT} error={errors.regionId}>
        <FormSelect
          {...fieldProps("regionId", errors.regionId, HINT)}
          value={regionId}
          onChange={(e) => {
            const next = e.target.value;
            setRegionId(next);
            // จังหวัดเดิมไม่อยู่ในเขตใหม่ → ล้าง
            const p = options.provinces.find((x) => x.id === provinceId);
            if (next && p && !p.regionIds.includes(next)) setProvinceId("");
          }}
          className={cn(inputCls, "h-11 pr-8")}
        >
          <option value="">— ไม่ระบุ —</option>
          {options.regions.map((r) => (
            <option key={r.id} value={r.id}>
              {r.code} {r.office}
            </option>
          ))}
        </FormSelect>
      </Field>
      <Field id="provinceId" label="จังหวัด" error={errors.provinceId}>
        <FormSelect
          {...fieldProps("provinceId", errors.provinceId)}
          value={provinceId}
          onChange={(e) => {
            const next = e.target.value;
            setProvinceId(next);
            const p = options.provinces.find((x) => x.id === next);
            if (p && !regionId) setRegionId(p.defaultRegionId);
          }}
          className={cn(inputCls, "h-11 pr-8")}
        >
          <option value="">— ไม่ระบุ —</option>
          {provinces.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </FormSelect>
      </Field>
    </div>
  );
}
