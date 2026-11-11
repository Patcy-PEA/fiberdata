"use client";

import { Combobox } from "@base-ui/react/combobox";
import { cn } from "@/lib/utils";
import { smallInput } from "./bits";

/**
 * ช่องชื่อจุด (ต้นทาง/ปลายทาง/สถานที่) — พิมพ์อิสระได้ และเสนอชื่อจุดที่มีในระบบตามข้อความที่พิมพ์ (ตัวกรองแบบมีคำนี้อยู่ในชื่อ)
 * ค่าคือข้อความที่พิมพ์เสมอ (controlled ทั้ง value และ inputValue) จึงไม่หายเมื่อปิดรายการโดยไม่เลือก
 */
export function PointInput({
  id,
  value,
  onChange,
  points,
  placeholder,
  invalid,
  describedBy,
  label,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  points: string[];
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  label: string;
}) {
  return (
    <Combobox.Root items={points} value={value || null} inputValue={value} onInputValueChange={(v) => onChange(v)} onValueChange={(v) => onChange(v ?? "")} autoHighlight={false}>
      <Combobox.Input
        id={id}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={placeholder}
        maxLength={300}
        title={value}
        className={cn(smallInput, "min-w-0 truncate px-2")}
      />
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} className="z-50">
          <Combobox.Popup className="max-h-[min(280px,var(--available-height))] w-max max-w-[min(420px,90vw)] min-w-(--anchor-width) overflow-y-auto rounded-xl bg-popover p-1.5 shadow-menu ring-1 ring-border data-empty:hidden">
            <Combobox.List>
              {(p: string) => (
                <Combobox.Item key={p} value={p} className="cursor-default rounded-lg px-3 py-2 text-sm text-ink outline-none select-none data-highlighted:bg-brand-purple-soft data-selected:font-semibold data-selected:text-primary">
                  {p}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
