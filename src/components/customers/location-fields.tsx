"use client";

import { useState } from "react";
import type { LocationOptions } from "@/lib/customers/load";
import { Field } from "./form-bits";
import { MultiPick } from "./multi-pick";

const HINT = "ถ้าไม่ระบุ ระบบใช้เขต/จังหวัดจากเส้นทาง Fiber ในสัญญา";

/**
 * เขต + จังหวัดของบริษัท (ไม่บังคับ เลือกได้หลายค่า)
 * - เลือกเขตแล้ว → รายการจังหวัดเหลือเฉพาะจังหวัดในเขตที่เลือก (รวมจังหวัดที่เลือกไว้แล้ว)
 * - เพิ่มจังหวัดตอนยังไม่ได้เลือกเขต → เพิ่มเขตปริยายของจังหวัดให้ (เอาออกเองได้)
 */
export function LocationFields({
  options,
  initialRegionIds,
  initialProvinceIds,
  errors,
}: {
  options: LocationOptions;
  initialRegionIds: string[];
  initialProvinceIds: string[];
  errors: { regionIds?: string; provinceIds?: string };
}) {
  const [regionIds, setRegionIds] = useState(initialRegionIds);
  const [provinceIds, setProvinceIds] = useState(initialProvinceIds);
  const provinces = regionIds.length ? options.provinces.filter((p) => p.regionIds.some((r) => regionIds.includes(r)) || provinceIds.includes(p.id)) : options.provinces;

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field id="regionIds" label="เขต" hint={HINT} error={errors.regionIds}>
        <MultiPick
          id="regionIds"
          name="regionIds"
          options={options.regions.map((r) => ({ id: r.id, label: `${r.code} ${r.office}` }))}
          value={regionIds}
          onChange={setRegionIds}
          addLabel="+ เพิ่มเขต"
          invalid={!!errors.regionIds}
          describedBy={errors.regionIds ? "regionIds-error" : "regionIds-hint"}
        />
      </Field>
      <Field id="provinceIds" label="จังหวัด" error={errors.provinceIds}>
        <MultiPick
          id="provinceIds"
          name="provinceIds"
          options={provinces.map((p) => ({ id: p.id, label: p.name }))}
          value={provinceIds}
          onChange={(next) => {
            setProvinceIds(next);
            const added = options.provinces.find((p) => next.includes(p.id) && !provinceIds.includes(p.id));
            if (added && !regionIds.length) setRegionIds([added.defaultRegionId]);
          }}
          addLabel="+ เพิ่มจังหวัด"
          invalid={!!errors.provinceIds}
          describedBy={errors.provinceIds ? "provinceIds-error" : undefined}
        />
      </Field>
    </div>
  );
}
