"use client";

import { FormSelect } from "@/components/ui/form-select";
import { Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { uploadPending } from "@/app/(app)/contracts/document-actions";
import { Field, inputCls } from "@/components/customers/form-bits";
import { D, formatBaht } from "@/lib/billing";
import { GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import { emptyGuarantee, formatDmyInput, type AttachmentDraft, type GuaranteeDraft, type GuaranteeFileRef } from "@/lib/contracts/validate";
import { ACCEPTED_TYPES } from "@/lib/documents/upload";
import { cn } from "@/lib/utils";
import { fp } from "./bits";

const field = cn(inputCls, "h-11");
const NUM = /^\d[\d,]*(\.\d+)?$/;

/**
 * รายการหลักประกันของฉบับ — วางได้หลายรายการ (เช่น เงินสด + e-LG) ยอดรวมเป็นหลักประกันของฉบับ
 * แต่ละรายการแนบไฟล์รายละเอียดของตัวเองได้ (ไฟล์เดิมของฉบับแสดงอย่างเดียว)
 */
export function GuaranteeEditor({
  items,
  onChange,
  errors,
  suggested,
  contractValue,
}: {
  items: GuaranteeDraft[];
  onChange: (next: GuaranteeDraft[]) => void;
  errors: Record<string, string>;
  /** 10% ของมูลค่าสัญญา (จัดรูปแล้ว) */
  suggested: string | null;
  /** มูลค่าทั้งสัญญา (จัดรูปแล้ว) — null = ยังคำนวณไม่ได้ (ระยะยังกรอกไม่ครบ) */
  contractValue: string | null;
}) {
  const set = (i: number, patch: Partial<GuaranteeDraft>) => onChange(items.map((g, j) => (j === i ? { ...g, ...patch } : g)));
  const total = items.reduce((s, g) => (NUM.test(g.amount.trim()) ? s.plus(D(g.amount.trim().replace(/,/g, ""))) : s), D(0));

  return (
    <section aria-labelledby="g-title" className="rounded-card border border-border bg-card px-5 py-5 shadow-card sm:px-6">
      <h2 id="g-title" className="mb-1 text-lg font-semibold">
        หลักประกันสัญญา
      </h2>
      <div className="mb-4 flex flex-col gap-1 text-sm text-ink-muted">
        <p>
          {contractValue && suggested ? (
            <>
              มูลค่าสัญญา <span className="font-semibold text-ink tabular-nums">{contractValue}</span> บาท · ปกติ 10% = <span className="font-semibold text-ink tabular-nums">{suggested}</span> บาท
            </>
          ) : (
            "ระบุวันเริ่ม–สิ้นสุดของทุกระยะเพื่อคำนวณมูลค่าสัญญาและยอด 10%"
          )}
        </p>
        <p>สามารถวางหลักประกันได้มากกว่า 1 รายการ (เช่น เงินสดร่วมกับ e-LG) · ระบบแจ้งเตือน กบท. เมื่อใกล้หมดอายุ · แนบไฟล์รายละเอียดในแต่ละรายการได้</p>
      </div>

      <ul className="flex flex-col gap-3">
        {items.map((g, i) => {
          const p = `guarantees.${i}`;
          return (
            <li key={i} className="rounded-control border border-border bg-surface p-3.5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-sm font-semibold text-primary">รายการที่ {i + 1}</span>
                <button
                  type="button"
                  onClick={() => onChange(items.filter((_, j) => j !== i))}
                  aria-label={`ลบหลักประกันรายการที่ ${i + 1}`}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-danger/5 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field id={`${p}.type`} label="ประเภท" error={errors[`${p}.type`]}>
                  <FormSelect {...fp(`${p}.type`, errors)} value={g.type} onChange={(e) => set(i, { type: e.target.value as GuaranteeDraft["type"] })} className={cn(field, "pr-8")}>
                    <option value="">— เลือกประเภท —</option>
                    {Object.entries(GUARANTEE_TYPE_LABEL).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </FormSelect>
                </Field>
                <Field id={`${p}.amount`} label="จำนวนเงิน (บาท)" error={errors[`${p}.amount`]}>
                  <input
                    {...fp(`${p}.amount`, errors)}
                    value={g.amount}
                    onChange={(e) => set(i, { amount: e.target.value })}
                    // กด Tab ตอนช่องว่าง = ใส่ยอดแนะนำ (รายการเดียว) แล้วไปช่องถัดไปตามปกติ
                    onKeyDown={(e) => {
                      if (e.key === "Tab" && !e.shiftKey && !g.amount.trim() && items.length === 1 && suggested) set(i, { amount: suggested });
                    }}
                    inputMode="decimal"
                    placeholder={items.length === 1 && suggested ? suggested : undefined}
                    className={cn(field, "tabular-nums")}
                  />
                </Field>
                <Field id={`${p}.validFrom`} label="มีผลตั้งแต่" hint="วว/ดด/ปปปป (พ.ศ.)" error={errors[`${p}.validFrom`]}>
                  <input {...fp(`${p}.validFrom`, errors)} value={g.validFrom} onChange={(e) => set(i, { validFrom: formatDmyInput(e.target.value) })} placeholder="11/02/2569" className={cn(field, "tabular-nums")} />
                </Field>
                <Field id={`${p}.validTo`} label="ถึงวันที่" hint="วว/ดด/ปปปป (พ.ศ.)" error={errors[`${p}.validTo`]}>
                  <input
                    {...fp(`${p}.validTo`, errors)}
                    disabled={!!g.noExpiry}
                    value={g.noExpiry ? "" : g.validTo}
                    onChange={(e) => set(i, { validTo: formatDmyInput(e.target.value) })}
                    placeholder="10/02/2570"
                    className={cn(field, "tabular-nums")}
                  />
                </Field>
                <label className="flex min-h-11 items-center gap-2.5 text-sm sm:col-span-2">
                  <input type="checkbox" checked={!!g.noExpiry} onChange={(e) => set(i, { noExpiry: e.target.checked })} className="size-4 accent-brand-purple" />
                  ไม่มีวันหมดอายุ (ไม่ต้องกรอก ถึงวันที่)
                </label>
                <Field id={`${p}.note`} label="หมายเหตุ" hint="เช่น เลขที่หนังสือค้ำประกัน / ธนาคารผู้ออก" className="sm:col-span-2">
                  <input id={`${p}.note`} value={g.note} onChange={(e) => set(i, { note: e.target.value })} maxLength={200} className={field} />
                </Field>
                <GuaranteeFiles existing={g.existing ?? []} files={g.files ?? []} onFiles={(files) => set(i, { files })} />
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onChange([...items, emptyGuarantee()])}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-control border border-input bg-surface px-4 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Plus className="size-4" aria-hidden="true" /> เพิ่มหลักประกัน
        </button>
        {items.length > 0 && (
          <p className="text-sm text-ink-muted">
            รวม <span className="text-lg font-semibold text-primary tabular-nums">{formatBaht(total)}</span> บาท
          </p>
        )}
      </div>
    </section>
  );
}

/** ไฟล์รายละเอียดของหลักประกันหนึ่งรายการ — อัปโหลดทีละไฟล์ผ่าน action เดียวกับแผงไฟล์สัญญา ไฟล์ที่เลือกผูกตอนบันทึก */
function GuaranteeFiles({ existing, files, onFiles }: { existing: GuaranteeFileRef[]; files: AttachmentDraft[]; onFiles: (next: AttachmentDraft[]) => void }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const add = async (list: FileList | null) => {
    const picked = Array.from(list ?? []);
    if (!picked.length) return;
    setBusy(true);
    setMessage(null);
    const next = [...files];
    const bad: string[] = [];
    for (const f of picked) {
      const fd = new FormData();
      fd.append("file", f);
      try {
        const r = await uploadPending({}, fd);
        if (r.upload) next.push({ ...r.upload, kind: "GUARANTEE", annexNo: "", title: "" });
        else bad.push(`${f.name}: ${r.message ?? "อัปโหลดไม่สำเร็จ"}`);
      } catch {
        bad.push(`${f.name}: อัปโหลดไม่สำเร็จ`);
      }
    }
    onFiles(next);
    setMessage(bad.length ? bad.join(" · ") : null);
    setBusy(false);
  };

  return (
    <div className="flex flex-col gap-2 sm:col-span-2">
      <p className="text-sm font-medium">
        ไฟล์รายละเอียดหลักประกัน <span className="font-normal text-ink-muted">(ไม่บังคับ · PDF, JPG, PNG ไม่เกิน 25 MB)</span>
      </p>
      {(existing.length > 0 || files.length > 0) && (
        <ul className="flex flex-col gap-1.5 text-sm">
          {existing.map((f) => (
            <li key={f.id} className="flex min-w-0 items-center gap-2">
              <a
                href={`/api/uploads/${f.key}`}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 truncate text-primary underline decoration-brand-purple/40 underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {f.fileName}
              </a>
              <span className="shrink-0 text-xs text-ink-muted">(ไฟล์เดิม)</span>
            </li>
          ))}
          {files.map((f, j) => (
            <li key={f.key} className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 truncate">{f.fileName}</span>
              <span className="shrink-0 text-xs text-ink-muted">(ใหม่)</span>
              <button
                type="button"
                onClick={() => onFiles(files.filter((_, k) => k !== j))}
                aria-label={`เอาไฟล์ ${f.fileName} ออก`}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-danger/5 hover:text-danger focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <label
        className={cn(
          "inline-flex min-h-11 w-fit cursor-pointer items-center gap-1.5 rounded-control border border-input bg-surface px-4 text-sm font-medium text-primary outline-none hover:bg-brand-purple-soft focus-within:ring-2 focus-within:ring-ring",
          busy && "pointer-events-none opacity-60",
        )}
      >
        <Plus className="size-4" aria-hidden="true" />
        {busy ? "กำลังอัปโหลด…" : "แนบไฟล์"}
        <input
          type="file"
          multiple
          accept={Object.keys(ACCEPTED_TYPES).join(",")}
          disabled={busy}
          className="sr-only"
          onChange={(e) => {
            void add(e.target.files);
            e.target.value = "";
          }}
        />
      </label>
      {message && (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      )}
    </div>
  );
}
