"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { setCoreStatus, type FormState } from "@/app/(app)/fiber/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { CoreStatus } from "@/generated/prisma/enums";
import type { CoreCounts } from "@/lib/fiber/compute";
import { CORE_STATUS_LABEL, SETTABLE_CORE_STATUSES } from "@/lib/fiber/labels";
import type { CoreCell } from "@/lib/fiber/load";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CORE_CELL, CORE_DOT, CoreStatusBadge } from "./core-tone";
import { keepValues, panelBody, panelFooter, SidePanel } from "./side-panel";

/** ช่อง core กว้างอย่างน้อย 44px (touch target) — จำนวนคอลัมน์ปรับตามความกว้าง */
export const coreGridCls = "grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-2";
export const coreCellCls = "flex aspect-square min-h-11 w-full items-center justify-center rounded-control border text-sm font-semibold tabular-nums";

const cellLabel = (c: CoreCell) =>
  `core ${c.number} — ${CORE_STATUS_LABEL[c.status]}${c.holder ? ` · ${c.holder.companyName} (${c.holder.contractNo})` : c.usedBy ? ` · ${c.usedBy}` : ""}`;

const REASON_HINT: Partial<Record<CoreStatus, string>> = {
  RESERVED: "เช่น จองให้คำขอใช้บริการเลขที่ … / งานขยายระบบ …",
  PEA_INTERNAL: "เช่น ใช้สื่อสาร SCADA / ระบบป้องกัน (Teleprotection)",
  FAULTY: "เช่น ผล OTDR พบจุดขาดที่ระยะ … km",
};

const LEGEND: { status: CoreCell["status"]; key: keyof CoreCounts }[] = [
  { status: "IN_USE", key: "inUse" },
  { status: "RESERVED", key: "reserved" },
  { status: "PEA_INTERNAL", key: "internal" },
  { status: "FAULTY", key: "faulty" },
  { status: "FREE", key: "free" },
];

/**
 * core ทุกแกนของเส้นทาง ลงสีตามสถานะ (REQUIREMENTS §7) — กดดูรายละเอียดราย core
 * กบท. กำหนดสถานะได้เฉพาะ core ที่ไม่ได้ผูกกับสัญญา; "รอระบุ" ไม่มีเลข จึงไม่อยู่ในตารางนี้ (แสดงเป็นกล่องแยก)
 */
export function CoreGrid({ segmentId, cells, counts, canSetStatus }: { segmentId: string; cells: CoreCell[]; counts: CoreCounts; canSetStatus: boolean }) {
  const [openNo, setOpenNo] = useState<number | null>(null);
  const selected = cells.find((c) => c.number === openNo) ?? null;

  return (
    <>
      <ul className={coreGridCls} aria-label={`core ทั้ง ${cells.length} แกน`}>
        {cells.map((c) => (
          <li key={c.number}>
            <button
              type="button"
              onClick={() => setOpenNo(c.number)}
              aria-label={cellLabel(c)}
              title={cellLabel(c)}
              className={cn(coreCellCls, CORE_CELL[c.status], "outline-none transition-shadow hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2")}
            >
              {c.number}
            </button>
          </li>
        ))}
      </ul>

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-muted">
        {LEGEND.filter((l) => counts[l.key] > 0 || l.status === "IN_USE" || l.status === "FREE").map((l) => (
          <li key={l.status} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn("size-3 rounded-[4px]", CORE_DOT[l.status], l.status === "FREE" && "border border-ink-subtle/50 bg-surface")} />
            {CORE_STATUS_LABEL[l.status]} <span className="font-semibold text-ink tabular-nums">{counts[l.key]}</span>
          </li>
        ))}
      </ul>

      <SidePanel open={selected !== null} onClose={() => setOpenNo(null)} eyebrow="รายละเอียด core" title={selected ? `core ${selected.number}` : "core"}>
        {selected && <CorePanel key={selected.number} segmentId={segmentId} cell={selected} canSetStatus={canSetStatus} onDone={() => setOpenNo(null)} />}
      </SidePanel>
    </>
  );
}

function CorePanel({ segmentId, cell, canSetStatus, onDone }: { segmentId: string; cell: CoreCell; canSetStatus: boolean; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(setCoreStatus.bind(null, segmentId, cell.number), {});
  const editable = canSetStatus && !cell.holder;

  // ค่าในฟอร์มเป็น state — ส่งไม่ผ่านแล้วค่าที่กรอกยังอยู่
  const [status, setStatus] = useState<CoreStatus>(cell.status);
  const [usedBy, setUsedBy] = useState(cell.usedBy ?? "");
  const [reason, setReason] = useState(cell.statusReason ?? "");

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const info = (
    <dl className="flex flex-col gap-4">
      <div>
        <dt className="mb-1.5 text-sm text-ink-muted">สถานะปัจจุบัน</dt>
        <dd>
          <CoreStatusBadge status={cell.status} />
        </dd>
      </div>
      <div>
        <dt className="mb-1 text-sm text-ink-muted">ผู้ใช้งาน</dt>
        <dd>
          {cell.holder ? (
            <>
              <span className="font-medium">{cell.holder.companyName}</span>
              <Link href={`/contracts/${cell.holder.contractId}`} className="mt-0.5 block w-fit rounded-sm text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                สัญญา {cell.holder.contractNo}
              </Link>
            </>
          ) : cell.usedBy ? (
            <span className="font-medium break-words">{cell.usedBy}</span>
          ) : (
            <span className="text-ink-subtle">ไม่ได้ผูกกับสัญญา</span>
          )}
        </dd>
      </div>
      {cell.statusReason && (
        <div>
          <dt className="mb-1 text-sm text-ink-muted">เหตุผล</dt>
          <dd className="break-words whitespace-pre-line">{cell.statusReason}</dd>
        </div>
      )}
      <div>
        <dt className="mb-1 text-sm text-ink-muted">ผล Loss ล่าสุด</dt>
        <dd className="tabular-nums">
          {cell.lastLoss ? (
            <>
              <span className="font-medium">{cell.lastLoss.lossDb} dB</span> <span className="text-sm text-ink-muted">· ทดสอบ {formatDmyBE(cell.lastLoss.measuredAt)}</span>
            </>
          ) : (
            <span className="text-ink-subtle">ยังไม่มีผลทดสอบ</span>
          )}
        </dd>
      </div>
    </dl>
  );

  if (!editable) {
    return (
      <>
        <div className={panelBody}>
          {info}
          {canSetStatus && cell.holder && (
            <p className="rounded-control bg-brand-purple-soft px-4 py-3 text-sm leading-relaxed text-ink-muted">core นี้ใช้งานตามสัญญา — สถานะเปลี่ยนเมื่อแก้ไขสัญญา (เพิ่ม/ลด core หรือเลิกเส้นทาง)</p>
          )}
        </div>
        <div className={panelFooter}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
        </div>
      </>
    );
  }

  const e = state.errors ?? {};
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        {info}
        <FormMessage message={state.message} />
        <fieldset className="flex flex-col gap-2 border-t border-divider pt-5" aria-describedby={e.status ? "status-error" : undefined}>
          <legend className="float-left mb-2 w-full text-sm font-medium">กำหนดสถานะ</legend>
          <div className="grid grid-cols-2 gap-2">
            {SETTABLE_CORE_STATUSES.map((s) => (
              <label
                key={s}
                className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-input bg-surface px-3.5 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring"
              >
                <input type="radio" name="status" value={s} checked={status === s} onChange={() => setStatus(s)} className="accent-primary" />
                {CORE_STATUS_LABEL[s]}
              </label>
            ))}
          </div>
          {e.status && (
            <p id="status-error" className="text-sm text-danger">
              {e.status}
            </p>
          )}
        </fieldset>

        {status === "PEA_INTERNAL" && (
          <Field id="usedBy" label="ผู้ใช้งาน (หน่วยงาน/ผู้รับผิดชอบ)" required error={e.usedBy}>
            <input {...fieldProps("usedBy", e.usedBy)} value={usedBy} onChange={(x) => setUsedBy(x.target.value)} maxLength={200} placeholder="เช่น กฟจ.ตัวอย่าง แผนกสื่อสาร" className={cn(inputCls, "h-11")} />
          </Field>
        )}
        {status !== "FREE" && (
          <Field id="statusReason" label="เหตุผล" required error={e.statusReason}>
            <textarea
              {...fieldProps("statusReason", e.statusReason)}
              value={reason}
              onChange={(x) => setReason(x.target.value)}
              rows={3}
              maxLength={500}
              placeholder={REASON_HINT[status]}
              className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")}
            />
          </Field>
        )}
        <p className="text-sm leading-relaxed text-ink-muted">
          “ใช้งาน” และ “รอระบุ” มาจากรายการบริการในสัญญา จึงไม่ได้ตั้งจากหน้านี้ — การเปลี่ยนสถานะจะแจ้ง กบข./กดส. และบันทึกเหตุผลในประวัติ
        </p>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึกสถานะ"}
        </button>
      </div>
    </form>
  );
}
