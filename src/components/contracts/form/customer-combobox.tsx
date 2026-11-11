"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown } from "lucide-react";
import { inputCls } from "@/components/customers/form-bits";
import { cn } from "@/lib/utils";

type Customer = { id: string; companyName: string };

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
}: {
  id: string;
  customers: Customer[];
  value: string;
  onChange: (customerId: string) => void;
  invalid?: boolean;
  describedBy?: string;
}) {
  const selected = customers.find((c) => c.id === value) ?? null;

  return (
    <Combobox.Root
      items={customers}
      value={selected}
      onValueChange={(c) => onChange(c?.id ?? "")}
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
                  <span className="min-w-0 flex-1">{c.companyName}</span>
                  <Combobox.ItemIndicator>
                    <Check className="size-4 text-primary" aria-hidden="true" />
                  </Combobox.ItemIndicator>
                </Combobox.Item>
              )}
            </Combobox.List>
          </Combobox.Popup>
        </Combobox.Positioner>
      </Combobox.Portal>
    </Combobox.Root>
  );
}
