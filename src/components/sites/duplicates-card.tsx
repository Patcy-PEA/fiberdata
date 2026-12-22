"use client";

import { FormSelect } from "@/components/ui/form-select";
import { Merge } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";
import { markDistinct, mergeSites, type FormState } from "@/app/(app)/sites/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type Ref = { id: string; name: string };

/** สรุปการรวม: จาก → ไปที่ไหน และอะไรเปลี่ยนบ้าง */
function MergeSummary({ from, into }: { from: string; into: string }) {
  return (
    <span className="flex flex-col gap-2.5">
      <span className="flex items-center gap-2 rounded-control bg-brand-purple-soft px-3 py-2 text-sm">
        <span className="min-w-0 flex-1 break-words text-ink-muted line-through decoration-ink-subtle">{from}</span>
        <span aria-hidden="true" className="shrink-0 text-primary">
          →
        </span>
        <span className="min-w-0 flex-1 font-semibold break-words text-primary">{into}</span>
      </span>
      <span className="flex flex-col gap-1 text-sm text-ink-muted">
        <span>ทรัพย์สิน รายการบริการ และไฟล์ → ย้ายไป “{into}”</span>
        <span>ชื่อเดิม → เป็นชื่ออื่นของ “{into}”</span>
        <span className="text-danger">ลบ “{from}” ออก (ย้อนกลับไม่ได้)</span>
      </span>
    </span>
  );
}

/** ปุ่ม + กล่องยืนยันก่อนทำ (ไม่ใช่การลบ จึงไม่ใช้ปุ่มสีแดง) */
function ConfirmAction({ action, title, description, label, trigger, triggerClassName }: { action: () => Promise<FormState>; title: string; description: ReactNode; label: string; trigger: ReactNode; triggerClassName: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<FormState>(action, {});
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={triggerClassName}>{trigger}</PopoverTrigger>
      <PopoverContent align="end" className="w-[min(340px,calc(100vw-32px))] gap-3 rounded-xl p-4 shadow-menu ring-border">
        <PopoverTitle className="text-base font-semibold">{title}</PopoverTitle>
        <PopoverDescription className="text-sm leading-relaxed text-ink-muted">{description}</PopoverDescription>
        <FormMessage message={state.message} />
        <form action={formAction} className="flex justify-end gap-2">
          <button type="button" onClick={() => setOpen(false)} className={buttonVariants({ variant: "outline" })}>
            ยกเลิก
          </button>
          <button type="submit" disabled={pending} className={buttonVariants()}>
            {pending ? "กำลังบันทึก…" : label}
          </button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

/**
 * สถานที่ซ้ำ: ชื่อที่ต่างแค่เว้นวรรค/คำย่อ ระบบรวมให้อัตโนมัติแล้ว — ที่เหลือ (ต่างกันที่คำ/เลข) แนะนำให้ผู้ใช้ตัดสินใจ
 * รวมเข้ากับที่นี่ หรือยืนยันว่า "ไม่ใช่ที่เดียวกัน"; เลือกรวมสถานที่อื่นเองได้กรณีระบบไม่แนะนำ
 */
export function DuplicatesCard({ siteId, siteName, similar, others }: { siteId: string; siteName: string; similar: Ref[]; others: Ref[] }) {
  return (
    <section aria-labelledby="dup-title" className="rounded-card border border-border bg-card shadow-card">
      <div className="border-b border-divider px-5 py-4">
        <h2 id="dup-title" className="flex items-center gap-2 text-lg font-semibold">
          {similar.length > 0 && <span aria-hidden="true" className="size-2.5 rounded-full bg-brand-gold" />}
          สถานที่ซ้ำ
        </h2>
        <p className="text-sm text-ink-muted">
          {similar.length ? `${similar.length} แห่งชื่อคล้ายกัน อาจเป็นที่เดียวกัน — ตรวจแล้วเลือกรวมหรือยืนยันว่าไม่ใช่` : "ชื่อที่ต่างแค่เว้นวรรคหรือคำย่อ ระบบรวมให้อัตโนมัติ"}
        </p>
      </div>
      {similar.length > 0 && (
        <ul className="divide-y divide-divider">
          {similar.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3">
              <Link href={`/sites/${o.id}`} className="min-w-0 flex-1 basis-40 font-medium break-words text-primary underline decoration-brand-purple/40 decoration-dashed underline-offset-4 outline-none hover:text-brand-purple focus-visible:ring-2 focus-visible:ring-ring">
                {o.name}
              </Link>
              <div className="flex shrink-0 gap-2">
                <ConfirmAction
                  action={markDistinct.bind(null, siteId, o.id)}
                  title="ไม่ใช่สถานที่เดียวกัน?"
                  description={`“${o.name}” กับ “${siteName}” เป็นคนละสถานที่ — ระบบจะไม่แนะนำให้รวมคู่นี้อีก`}
                  label="ยืนยัน"
                  trigger="ไม่ใช่ที่เดียวกัน"
                  triggerClassName={buttonVariants({ variant: "outline", size: "sm" })}
                />
                <ConfirmAction
                  action={mergeSites.bind(null, siteId, o.id)}
                  title="รวมเข้ากับสถานที่นี้?"
                  description={<MergeSummary from={o.name} into={siteName} />}
                  label="รวมสถานที่"
                  trigger={
                    <>
                      <Merge aria-hidden="true" /> รวมเข้าที่นี่
                    </>
                  }
                  triggerClassName={buttonVariants({ size: "sm" })}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <MergeOther siteId={siteId} siteName={siteName} others={others} />
    </section>
  );
}

function MergeOther({ siteId, siteName, others }: { siteId: string; siteName: string; others: Ref[] }) {
  const [fromId, setFromId] = useState("");
  const from = others.find((o) => o.id === fromId);
  const hint = "ใช้เมื่อระบบไม่แนะนำ — รายการบริการ ทรัพย์สิน และไฟล์ของสถานที่ที่เลือกจะย้ายมาที่นี่";

  return (
    <div className="flex flex-col gap-3 border-t border-divider px-5 py-4">
      <Field id="fromId" label="รวมสถานที่อื่นเข้ามา" hint={hint}>
        <FormSelect {...fieldProps("fromId", undefined, hint)} value={fromId} onChange={(x) => setFromId(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
          <option value="">— เลือกสถานที่ —</option>
          {others.map((o) => (
            <option key={o.id} value={o.id}>
              {o.name}
            </option>
          ))}
        </FormSelect>
      </Field>
      <div>
        {from ? (
          <ConfirmAction
            key={from.id}
            action={mergeSites.bind(null, siteId, from.id)}
            title="รวมเข้ากับสถานที่นี้?"
            description={<MergeSummary from={from.name} into={siteName} />}
            label="รวมสถานที่"
            trigger={
              <>
                <Merge aria-hidden="true" /> รวมเข้าที่นี่
              </>
            }
            triggerClassName={buttonVariants({ variant: "outline" })}
          />
        ) : (
          <button type="button" disabled className={buttonVariants({ variant: "outline" })}>
            <Merge aria-hidden="true" /> รวมเข้าที่นี่
          </button>
        )}
      </div>
    </div>
  );
}
