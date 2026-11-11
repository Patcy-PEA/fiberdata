"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown } from "lucide-react";
import { inputCls } from "@/components/customers/form-bits";
import { cn } from "@/lib/utils";
import { useState } from "react";

export type Customer = { id: string; companyName: string };

/** รายการพิเศษท้ายลิสต์ "+ เพิ่มคู่สัญญาใหม่" — id นี้ไม่เคยถูกเลือกเป็นค่า มีไว้เรียก onCreate เท่านั้น */
export const CREATE_ID = "__create__";
const norm = (s: string) => s.trim().replace(/s+/g, " ").toLowerCase();

/** ใส่รายการ "เพิ่มใหม่" ท้ายลิสต์เมื่อพิมพ์อยู่และยังไม่มีชื่อที่ตรงทั้งหมด (ชื่อของมันคือข้อความที่พิมพ์ จึงผ่านตัวกรองของ Combobox เสมอ) */
export function withCreateItem(customers: Customer[], typed: string, enabled: boolean): Customer[] {
  const t = typed.trim().replace(/s+/g, " ");
  if (!enabled || !t || customers.some((c) => norm(c.companyName) === norm(t))) return customers;
  return [...customers, { id: CREATE_ID, companyName: t }];
}

export const createLabel = (typed: string) => `+ เพิ่มคู่สัญญาใหม่: "${typed}"`;

/**
 * เลือกคู่สัญญาแบบพิมพ์ค้นหา — พิมพ์ส่วนใดของชื่อบริษัทก็ได้ รายการที่ตรงขึ้นข้างล่าง (คีย์บอร์ด ↑↓ Enter ได้)
 * ใช้ Combobox ของ Base UI (ARIA combobox ครบ) แทน <select>
 */
export function CustomerCombobox({
  id,
  customers,
  value,
  onChange,
  invalid,
  describedBy,
  onCreate,
  exclude = [],
}: {
  id: string;
  customers: Customer[];
  value: string;
  onChange: (customerId: string) => void;
  invalid?: boolean;
  describedBy?: string;
  /** พิมพ์ชื่อที่ยังไม่มี → แสดงรายการ "+ เพิ่มคู่สัญญาใหม่" ท้ายลิสต์ */
  onCreate?: (typed: string) => void;
  /** id ที่ซ่อนจากรายการ (เช่น บริษัทที่อยู่ในกลุ่มใช้ร่วมแล้ว) */
  exclude?: string[];
}) {
  const selected = customers.find((c) => c.id === value) ?? null;
  const [typed, setTyped] = useState("");
  const items = withCreateItem(
    customers.filter((c) => c.id === value || !exclude.includes(c.id)),
    typed,
    !!onCreate,
  );

  return (
    <Combobox.Root
      items={items}
      value={selected}
      onInputValueChange={setTyped}
      onValueChange={(c) => {
        if (c?.id === CREATE_ID) onCreate?.(c.companyName);
        else onChange(c?.id ?? "");
      }}
      itemToStringLabel={(c) => c.companyName}
      isItemEqualToValue={(a, b) => a.id === b.id}
      autoHighlight
    >
      <div className="relative">
        <Combobox.Input
          id={id}
          placeholder="พิมพ์ชื่อบริษัทเพื่อค้นหา"
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={cn(inputCls, "h-11 pr-10")}
        />
        <Combobox.Trigger
          aria-label="แสดงรายชื่อบริษัททั้งหมด"
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-control text-ink-muted outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ChevronDown className="size-4" aria-hidden="true" />
        </Combobox.Trigger>
      </div>
      <Combobox.Portal>
        <Combobox.Positioner sideOffset={4} className="z-50">
          <Combobox.Popup className="max-h-[min(320px,var(--available-height))] w-(--anchor-width) overflow-y-auto rounded-xl bg-popover p-1.5 shadow-menu ring-1 ring-border">
            <Combobox.Empty className="px-3 py-2 text-sm text-ink-muted">ไม่พบบริษัทที่ตรงกับคำค้น</Combobox.Empty>
            <Combobox.List>
              {(c: Customer) => (
                <Combobox.Item
                  key={c.id}
                  value={c}
                  className="flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink outline-none select-none data-highlighted:bg-brand-purple-soft data-selected:font-semibold data-selected:text-primary"
                >
                  {c.id === CREATE_ID ? (
                    <span className="min-w-0 flex-1 font-medium text-primary">{createLabel(c.companyName)}</span>
                  ) : (
                    <>
                      <span className="min-w-0 flex-1">{c.companyName}</span>
                      <Combobox.ItemIndicator>
                        <Check className="size-4 text-primary" aria-hidden="true" />
                      </Combobox.ItemIndicator>
                    </>
                  )}
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
