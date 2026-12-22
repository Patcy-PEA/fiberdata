"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { inputCls } from "@/components/customers/form-bits";
import { cn } from "@/lib/utils";

const split = (v: string) => (v === "" ? [] : v.split("\n"));
const iconBtn =
  "flex size-9 shrink-0 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30";

/**
 * หมายเหตุใต้ตารางเป็นรายข้อ: เพิ่ม/ลบ/ย้ายลำดับได้ ข้อยาวขึ้นหลายบรรทัดเอง
 * ค่าที่ส่งออกยังเป็นข้อความเดียว (1 บรรทัด = 1 ข้อ) — ข้อว่างตัดทิ้งตอนบันทึก (noteLines)
 */
export function NoteList({
  id,
  value,
  onChange,
  suggested = [],
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  /** ข้อที่ระบบแนะนำ (เช่น ข้อใช้ร่วมกับบริษัทอื่น) — ถ้าไม่อยู่ในรายการ (ลบไปแล้ว) แสดงปุ่มเติมกลับ */
  suggested?: string[];
}) {
  const [items, setItems] = useState(() => split(value));
  const focusNext = useRef<number | null>(null);
  // ค่าจากภายนอกเปลี่ยน (เช่นลบระยะแล้วลำดับเลื่อน) → ตามค่านั้น; ข้อว่างที่ยังไม่ได้พิมพ์อยู่ในสถานะนี้เท่านั้น
  if (value !== items.join("\n")) setItems(split(value));

  const set = (next: string[]) => {
    setItems(next);
    onChange(next.join("\n"));
  };
  const edit = (i: number, text: string) =>
    set(items.map((x, k) => (k === i ? text.replace(/\r?\n/g, " ") : x)));
  const move = (i: number, d: -1 | 1) => {
    const next = [...items];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set(next);
  };
  const add = (at = items.length) => {
    focusNext.current = at;
    set([...items.slice(0, at), "", ...items.slice(at)]);
  };

  return (
    <div className="flex flex-col gap-2">
      {items.map((text, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <span className="w-7 shrink-0 pt-2.5 text-right text-sm text-ink-muted tabular-nums">
            {i + 1}.
          </span>
          <textarea
            id={i === 0 ? id : undefined}
            ref={(el) => {
              if (el && focusNext.current === i) {
                focusNext.current = null;
                el.focus();
              }
            }}
            value={text}
            rows={1}
            maxLength={500}
            aria-label={`ข้อ ${i + 1}`}
            onChange={(e) => edit(i, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add(i + 1);
              }
            }}
            className={cn(
              inputCls,
              "min-h-10 flex-1 resize-none py-2 [field-sizing:content]",
            )}
          />
          <button
            type="button"
            className={iconBtn}
            onClick={() => move(i, -1)}
            disabled={i === 0}
            aria-label={`เลื่อนข้อ ${i + 1} ขึ้น`}
          >
            <ArrowUp className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={iconBtn}
            onClick={() => move(i, 1)}
            disabled={i === items.length - 1}
            aria-label={`เลื่อนข้อ ${i + 1} ลง`}
          >
            <ArrowDown className="size-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={cn(iconBtn, "hover:text-danger")}
            onClick={() => set(items.filter((_, k) => k !== i))}
            aria-label={`ลบข้อ ${i + 1}`}
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </div>
      ))}
      {!items.length && (
        <p id={id} className="text-sm text-ink-muted">
          ไม่มีหมายเหตุใต้ตารางนี้
        </p>
      )}
      {suggested
        .filter((t) => !items.includes(t))
        .map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => set([t, ...items])}
            className="inline-flex w-fit items-start gap-1 rounded-control px-2 py-1.5 text-left text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> เติมข้อ: {t}
          </button>
        ))}
      <button
        type="button"
        onClick={() => add()}
        className="inline-flex w-fit items-center gap-1 rounded-control px-2 py-1.5 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Plus className="size-4" aria-hidden="true" /> เพิ่มหมายเหตุ
      </button>
    </div>
  );
}
