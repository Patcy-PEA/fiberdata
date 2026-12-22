"use client";

import { useState } from "react";
import { inputCls } from "@/components/customers/form-bits";
import { cn } from "@/lib/utils";

/** พิมตัวเลขล้วนได้ — ใส่ / ให้เองตามตำแหน่ง (ว/ด/ปปปป) */
function formatBeDate(raw: string) {
  const d = raw.replace(/\D/g, "").slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}

/** วันที่ (Date จากฐานข้อมูล) → ว/ด/ปปปป พ.ศ. สำหรับใส่ในช่อง */
export function toBEText(d: Date | string | null) {
  if (!d) return "";
  const x = new Date(d);
  return `${String(x.getUTCDate()).padStart(2, "0")}/${String(x.getUTCMonth() + 1).padStart(2, "0")}/${x.getUTCFullYear() + 543}`;
}

/** ช่องวันที่ ว/ด/ปปปป (พ.ศ.) — เซิร์ฟเวอร์แปลงเป็น ค.ศ. และตรวจความถูกต้อง */
export function BeDateInput({ id, name, initial = "" }: { id: string; name: string; initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      placeholder="11/02/2569"
      value={value}
      onChange={(ev) => setValue(formatBeDate(ev.target.value))}
      maxLength={10}
      className={cn(inputCls, "h-12 text-base")}
    />
  );
}
