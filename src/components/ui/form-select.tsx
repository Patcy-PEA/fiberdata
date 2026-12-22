"use client";

import { ChevronDown } from "lucide-react";
import { Children, Fragment, isValidElement, useState, type ComponentProps, type ReactNode } from "react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type Opt = { value: string; label: ReactNode; disabled: boolean };

/** อ่าน <option> จาก children (รวม fragment/array) — ใช้ API เดียวกับ <select> เดิม */
function readOptions(nodes: ReactNode, out: Opt[] = []): Opt[] {
  Children.forEach(nodes, (n) => {
    if (!isValidElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>(n)) return;
    if (n.type === Fragment) return void readOptions(n.props.children, out);
    const { value, disabled, children } = n.props;
    out.push({ value: String(value ?? textOf(children)), label: children, disabled: !!disabled });
  });
  return out;
}

function textOf(n: ReactNode): string {
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(textOf).join("");
  return "";
}

type Props = Pick<ComponentProps<"select">, "id" | "name" | "form" | "required" | "disabled" | "className" | "children" | "aria-invalid" | "aria-describedby" | "aria-label" | "aria-labelledby"> & {
  value?: string | number;
  defaultValue?: string | number;
  /** handler เดิมของ <select> ใช้ได้ตามเดิม (อ่านได้เฉพาะ e.target.value / e.target.name) */
  onChange?: (e: { target: { value: string; name: string } }) => void;
};

/**
 * แทน <select> ของเบราว์เซอร์ด้วยเมนูสีขาวแบบเดียวกับตัวกรอง (DropdownMenu)
 * ใช้แทนกันได้ตรง ๆ: เปลี่ยนแค่ชื่อแท็ก <select> → <FormSelect> โดย <option>, name, required, disabled, value/defaultValue ใช้เหมือนเดิม
 * ค่าจริงที่ส่งกับฟอร์มยังอยู่ใน <select> ที่ซ่อนไว้ → FormData และ required ทำงานเหมือนเดิม
 */
export function FormSelect({ className, children, value, defaultValue, onChange, id, name, required, disabled, form, ...aria }: Props) {
  const [inner, setInner] = useState(String(defaultValue ?? ""));
  const current = value === undefined ? inner : String(value);
  const options = readOptions(children);
  // เหมือน <select>: ไม่มีค่าตรง → แสดงตัวเลือกแรก
  const selected = options.find((o) => o.value === current) ?? options[0];

  const pick = (v: string) => {
    if (value === undefined) setInner(v);
    onChange?.({ target: { value: v, name: name ?? "" } });
  };

  return (
    // wrapper ต้องรับบทแทน <select> ในแถว flex / ความกว้างอัตโนมัติ ตาม className เดิมของจุดใช้งาน
    <div className={cn("relative min-w-0", /\bflex-1\b/.test(className ?? "") && "flex-1", /\bw-auto\b/.test(className ?? "") && "w-fit max-w-full")}>
      <select
        tabIndex={-1}
        aria-hidden="true"
        name={name}
        form={form}
        required={required}
        disabled={disabled}
        value={selected?.value ?? ""}
        onChange={() => {}}
        className="pointer-events-none absolute inset-0 size-full opacity-0"
      >
        {children}
      </select>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          id={id}
          disabled={disabled}
          type="button"
          {...aria}
          className={cn("flex items-center justify-between gap-2 pr-9 text-left disabled:cursor-not-allowed", className)}
        >
          <span className={cn("min-w-0 flex-1 truncate", selected?.disabled && "text-ink-subtle")}>{selected?.label}</span>
          <ChevronDown className="pointer-events-none absolute right-3 size-4 shrink-0 text-ink-muted" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-[min(340px,var(--available-height))] w-auto max-w-[min(32rem,calc(100vw-2rem))] min-w-(--anchor-width) rounded-xl p-1.5 shadow-menu ring-border"
        >
          {options.map((o) => (
            <DropdownMenuItem
              key={o.value}
              disabled={o.disabled}
              onClick={() => pick(o.value)}
              className={cn("rounded-lg px-3 py-2 text-sm", o.value === selected?.value && "bg-brand-purple-tint font-semibold text-primary")}
            >
              {o.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
