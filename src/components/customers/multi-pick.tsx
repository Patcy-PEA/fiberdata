"use client";

import { X } from "lucide-react";
import { FormSelect } from "@/components/ui/form-select";
import { cn } from "@/lib/utils";
import { inputCls } from "./form-bits";

export type PickOption = { id: string; label: string };

/**
 * เลือกได้หลายค่า (เขต/จังหวัด): เลือกจากรายการเพื่อเพิ่ม แล้วลบทีละค่าที่ชิป — ค่าที่เลือกส่งเป็น hidden input ชื่อ `name` ซ้ำหลายตัว (FormData.getAll)
 * `id` อยู่ที่ช่องเลือกเพิ่ม เพื่อให้ป้าย (label htmlFor) และข้อความผิดพลาดผูกถูกช่อง
 */
export function MultiPick({
  id,
  name,
  options,
  value,
  onChange,
  addLabel = "+ เพิ่ม",
  invalid,
  describedBy,
  className,
}: {
  id: string;
  name?: string;
  options: PickOption[];
  value: string[];
  onChange: (next: string[]) => void;
  addLabel?: string;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}) {
  const chosen = value.flatMap((v) => options.find((o) => o.id === v) ?? []);
  const rest = options.filter((o) => !value.includes(o.id));
  return (
    <div className="flex flex-col gap-2">
      {name && value.map((v) => <input key={v} type="hidden" name={name} value={v} />)}
      {chosen.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {chosen.map((o) => (
            <li key={o.id} className="inline-flex h-7 items-center gap-1 rounded-full bg-brand-purple-soft pr-1 pl-3 text-sm text-primary">
              {o.label}
              <button
                type="button"
                aria-label={`เอา ${o.label} ออก`}
                onClick={() => onChange(value.filter((v) => v !== o.id))}
                className="flex size-5 items-center justify-center rounded-full text-ink-muted outline-none hover:bg-white/70 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <FormSelect
        id={id}
        value=""
        onChange={(e) => e.target.value && onChange([...value, e.target.value])}
        aria-invalid={invalid ? true : undefined}
        aria-describedby={describedBy}
        className={cn(inputCls, "h-11 pr-8", className)}
      >
        <option value="">{rest.length ? addLabel : "เลือกครบทุกรายการแล้ว"}</option>
        {rest.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </FormSelect>
    </div>
  );
}
