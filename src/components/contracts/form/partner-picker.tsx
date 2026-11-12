"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { inputCls } from "@/components/customers/form-bits";
import { cn } from "@/lib/utils";
import { CREATE_ID, CREATE_ITEM_CLASS, createLabel, withCreateItem, type Customer } from "./create-item";

/**
 * เลือกบริษัทที่ใช้ร่วมกัน (หารค่าบริการ) ของแถวหนึ่ง — เลือกได้หลายบริษัท แสดงเป็นชิป
 * ไม่รวมคู่สัญญาหลักของสัญญา (exclude)
 */
export function PartnerPicker({
  id = "sharedWith",
  customers,
  value,
  exclude,
  onChange,
  onCreate,
  error,
  label = "ใช้ร่วมกับ (ถ้ามี)",
  hint = "สัญญาที่ใช้ร่วม: เลือกบริษัทในกลุ่มที่หารค่าบริการกัน",
}: {
  id?: string;
  customers: Customer[];
  value: string[];
  /** id คู่สัญญาหลัก — ไม่ให้เลือกซ้ำ */
  exclude: string;
  onChange: (ids: string[]) => void;
  onCreate?: (typed: string) => void;
  error?: string;
  /** null = ซ่อนป้าย (มีหัวข้ออื่นอยู่แล้ว) แต่ยังอ่านออกเสียงได้ */
  label?: string | null;
  hint?: string;
}) {
  const [typed, setTyped] = useState("");
  const selected = value.map((v) => customers.find((c) => c.id === v)).filter((c): c is Customer => !!c);
  const pool = customers.filter((c) => c.id !== exclude);
  const items = withCreateItem(pool, typed, !!onCreate);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={label === null ? "sr-only" : "text-sm font-medium"}>
        {label ?? "ใช้ร่วมกับ"}
      </label>
      <Combobox.Root
        multiple
        items={items}
        value={selected}
        inputValue={typed}
        onInputValueChange={setTyped}
        onValueChange={(next: Customer[]) => {
          setTyped("");
          const created = next.find((c) => c.id === CREATE_ID);
          if (created) {
            onCreate?.(created.companyName);
            return;
          }
          onChange(next.map((c) => c.id));
        }}
        itemToStringLabel={(c: Customer) => c.companyName}
        isItemEqualToValue={(a: Customer, b: Customer) => a.id === b.id}
        autoHighlight
      >
        <Combobox.Chips
          aria-invalid={error ? true : undefined}
          className={cn(inputCls, "flex min-h-11 flex-wrap items-center gap-1.5 py-1.5 has-focus-visible:border-brand-purple has-focus-visible:ring-2 has-focus-visible:ring-ring/40")}
        >
          {selected.map((c) => (
            <Combobox.Chip key={c.id} className="flex items-center gap-1 rounded-control bg-brand-purple-soft py-1 pr-1 pl-2.5 text-sm font-medium text-primary">
              {c.companyName}
              <Combobox.ChipRemove
                aria-label={`เอา ${c.companyName} ออกจากกลุ่มใช้ร่วม`}
                className="flex size-6 items-center justify-center rounded-control text-ink-muted outline-none hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </Combobox.ChipRemove>
            </Combobox.Chip>
          ))}
          <Combobox.Input
            id={id}
            placeholder={selected.length ? "" : "พิมพ์ชื่อบริษัทเพื่อค้นหา"}
            aria-describedby={error ? `${id}-error` : `${id}-hint`}
            className="h-8 min-w-40 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-subtle"
          />
        </Combobox.Chips>
        <Combobox.Portal>
          <Combobox.Positioner sideOffset={4} className="z-50">
            <Combobox.Popup className="max-h-[min(320px,var(--available-height))] w-(--anchor-width) overflow-y-auto rounded-xl bg-popover p-1.5 shadow-menu ring-1 ring-border">
              <Combobox.Empty className="px-3 py-2 text-sm text-ink-muted">ไม่พบบริษัทที่ตรงกับคำค้น</Combobox.Empty>
              <Combobox.List>
                {(c: Customer) => (
                  <Combobox.Item
                    key={c.id}
                    value={c}
                    className={cn("flex cursor-default items-center gap-2 rounded-lg px-3 py-2 text-sm text-ink outline-none select-none data-highlighted:bg-brand-purple-soft data-selected:font-semibold data-selected:text-primary", c.id === CREATE_ID && CREATE_ITEM_CLASS)}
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
      {error ? (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      ) : (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
