"use client";

import { Combobox } from "@base-ui/react/combobox";
import { normNode } from "@/lib/contracts/routes";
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
  suggested,
  inputClassName,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  points: string[];
  placeholder?: string;
  invalid?: boolean;
  describedBy?: string;
  label: string;
  /** คำแนะนำที่ขึ้นก่อนรายการอื่น (เช่น ปลายทางที่เชื่อมกับต้นทางอยู่แล้ว) พร้อมข้อความกำกับ */
  suggested?: { name: string; hint: string }[];
  /** แทนที่สไตล์ช่องกรอก (ค่าเริ่มต้น = smallInput ในตารางรายการสัญญา) */
  inputClassName?: string;
  disabled?: boolean;
}) {
  const hints = new Map((suggested ?? []).map((x) => [x.name, x.hint]));
  const taken = new Set((suggested ?? []).map((x) => normNode(x.name)));
  const items = suggested?.length ? [...suggested.map((x) => x.name), ...points.filter((p) => !taken.has(normNode(p)))] : points;
  return (
    <Combobox.Root items={items} value={value || null} inputValue={value} onInputValueChange={(v) => onChange(v)} onValueChange={(v) => onChange(v ?? "")} autoHighlight={false} disabled={disabled}>
      <Combobox.Input
        id={id}
        disabled={disabled}
        aria-label={label}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        placeholder={placeholder}
        maxLength={300}
        title={value}
        className={cn(inputClassName ?? smallInput, "min-w-0 truncate px-2")}
      />
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} className="z-50">
          <Combobox.Popup className="max-h-[min(280px,var(--available-height))] w-max max-w-[min(420px,90vw)] min-w-(--anchor-width) overflow-y-auto rounded-xl bg-popover p-1.5 shadow-menu ring-1 ring-border data-empty:hidden">
            <Combobox.List>
              {(p: string) => (
                <Combobox.Item key={p} value={p} className="flex cursor-default items-center gap-3 rounded-lg px-3 py-2 text-sm text-ink outline-none select-none data-highlighted:bg-brand-purple-soft data-selected:font-semibold data-selected:text-primary">
                  <span className="min-w-0 flex-1">{p}</span>
                  {hints.has(p) && <span className="shrink-0 text-xs font-normal whitespace-nowrap text-success tabular-nums">{hints.get(p)}</span>}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
