"use client";

import { Popover } from "@base-ui/react/popover";
import { CalendarCheck, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { attachReservationFile, confirmReservation, connectReservation, deleteReservationFile, markNoContract, rejectReservation, unmarkNoContract, updateReservation, updateReservationFile, type FormState } from "@/app/(app)/reservations/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { CORE_CELL, CORE_DOT } from "@/components/fiber/core-tone";
import { SegmentFiles } from "@/components/fiber/segment-files";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { formatDateTh, formatDateTimeBE } from "@/lib/format";
import { ORG_KIND_LABEL, reservationStatusText } from "@/lib/reservations/labels";
import type { ReservationItem, ReservationRow } from "@/lib/reservations/load";
import { cn } from "@/lib/utils";
import { BeDateInput, toBEText } from "./be-date-input";
import { CancelConnectionButton, CancelReservationButton } from "./cancel-use";
import { ReservationForm } from "./reservation-form";

type Customers = { id: string; companyName: string }[];

// สีป้ายสถานะ: รอยืนยัน = สีของ core "จอง", ยืนยันแล้ว/ผูกแล้ว = สีของ core "ใช้งาน", ยกเลิก = สีของ core "ว่าง"
export const STATUS_TONE: Record<ReservationRow["status"], string> = { OPEN: CORE_CELL.RESERVED, CONFIRMED: CORE_CELL.IN_USE, LINKED: CORE_CELL.IN_USE, CANCELLED: CORE_CELL.FREE };
/** ใบภายนอกที่ยืนยันแล้วยังต้องผูกสัญญา — ภายในไม่มีสัญญาให้ผูก */
export const statusText = reservationStatusText;
/** ใบที่ยังถือ core/port อยู่ (รอยืนยัน หรือยืนยันแล้วรอผูกสัญญา) — แก้/ยกเลิก/แนบไฟล์ได้ */
export const isActive = (r: ReservationRow) => r.status === "OPEN" || (r.status === "CONFIRMED" && r.items.some((i) => i.open));
const link = "text-primary underline-offset-4 hover:underline";
const outlineLg = buttonVariants({ variant: "outline", size: "lg" });

/** ป้ายของใบ — ใบที่ยังถือ core/port ใช้ป้ายประเภทเดียวกันทุกที่ (kindOf: แถวในหน้าเส้นทาง, หน้าต่างรายการ, รายละเอียด); ผูกสัญญาแล้ว/ยกเลิก/ภายในที่ยืนยันแล้ว ใช้ป้ายสถานะ */
export function StatusBadge({ row }: { row: ReservationRow }) {
  const badge = isActive(row) ? kindOf(row) : { text: statusText(row), tone: STATUS_TONE[row.status] };
  return <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-medium whitespace-nowrap", badge.tone)}>{badge.text}</span>;
}

export function ReservationCard({
  row,
  customers,
  canEdit,
  mayConfirm,
  viewerId,
  flat = false,
  short = false,
}: {
  row: ReservationRow;
  customers: Customers;
  canEdit: boolean;
  /** กบข./กดส.: ยืนยัน/ไม่รับใบที่รอยืนยัน */
  mayConfirm: boolean;
  /** ผู้ที่เปิดดู — แก้ไข/ยกเลิกได้เฉพาะใบที่ตัวเองบันทึก (createdBy) */
  viewerId: string;
  flat?: boolean;
  /** อยู่ในหน้าของเส้นทาง/อุปกรณ์นั้นอยู่แล้ว — แสดงรายการแค่ "core 1" ไม่ซ้ำชื่อเส้นทาง */
  short?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [markingNoContract, setMarkingNoContract] = useState(false);
  const editable = canEdit && isActive(row);
  const manageable = editable && row.createdBy === viewerId;
  // บริษัทภายนอกที่ใช้อยู่/ยืนยันแล้ว แต่ไม่อยู่ในกลุ่มที่ต้องทำสัญญา — ตั้งเป็น "ไม่ต้องทำสัญญา" ได้ (ยกเลิกภายหลังได้)
  const waitContract = editable && row.status === "CONFIRMED" && row.orgKind === "EXTERNAL" && !row.noContract;
  // รอเชื่อมต่อใช้งาน (ยังไม่ observed) → กบข./กดส. กด "เชื่อมต่อใช้งาน" แทน; ใช้งานอยู่แล้ว (observed) จึงตั้งไม่ต้องทำสัญญาได้
  const canConnect = waitContract && mayConfirm && !row.observed;
  const canMarkNoContract = waitContract && row.observed;
  const deciding = mayConfirm && row.status === "OPEN";

  return (
    <article className={cn("flex flex-col gap-4", !flat && "rounded-card border border-border bg-card px-4 py-4 shadow-card")}>
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className={cn("font-semibold break-words", flat ? "text-lg" : "text-base")}>{row.orgName}</h3>
          <p className="text-sm text-ink-muted">{ORG_KIND_LABEL[row.orgKind]}</p>
        </div>
        <StatusBadge row={row} />
      </header>
      <dl className="grid grid-cols-[88px_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2.5 rounded-control bg-surface px-4 py-3.5 text-sm ring-1 ring-border">
        <dt className="text-ink-muted">{row.observed && !row.connectedAt ? "ผู้บันทึก" : "ผู้ขอ"}</dt>
        <dd className="break-words">
          {row.requesterName}
          {row.phone && <span className="text-ink-muted"> · {row.phone}</span>}
        </dd>
        {row.reason && (
          <>
            <dt className="text-ink-muted">เหตุผล</dt>
            <dd className="break-words whitespace-pre-line">{row.reason}</dd>
          </>
        )}
        {row.items.length > 0 && (
          <>
            <dt className="text-ink-muted">{row.observed ? "รายการที่ใช้งาน" : "รายการที่จอง"}</dt>
            <dd>
              <ul className="flex flex-col gap-1">
                {row.items.map((it) => (
                  <li key={it.id}>
                    <Link href={it.href} className={cn(link, "break-words")}>
                      {short ? it.label.split(" · ")[0] : it.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </dd>
          </>
        )}
        {row.contract && (
          <>
            <dt className="text-ink-muted">สัญญา</dt>
            <dd>
              <Link href={`/contracts/${row.contract.id}`} className={cn(link, "font-medium")}>
                {row.contract.contractNo}
              </Link>
            </dd>
          </>
        )}
        {row.connectDate && (
          <>
            <dt className="text-ink-muted">แผนเชื่อมต่อ</dt>
            <dd className="break-words">{formatDateTh(row.connectDate)}</dd>
          </>
        )}
        {row.connectedAt && (
          <>
            <dt className="text-ink-muted">เชื่อมต่อจริง</dt>
            <dd className="break-words">{formatDateTh(row.connectedAt)}</dd>
          </>
        )}
        {row.usedSince && (
          <>
            <dt className="text-ink-muted">วันที่ใช้งาน</dt>
            <dd className="break-words">{formatDateTh(row.usedSince)}</dd>
          </>
        )}
        {row.confirmedAt && (
          <>
            <dt className="text-ink-muted">{row.observed && !row.connectedAt ? "บันทึกการใช้งาน" : "ยืนยันเมื่อ"}</dt>
            <dd className="break-words">{row.observed && !row.connectedAt ? `${formatDateTimeBE(row.confirmedAt)} · ${row.confirmedBy ?? "-"}` : formatDateTimeBE(row.confirmedAt)}</dd>
          </>
        )}
      </dl>
      {row.status === "OPEN" && !mayConfirm && <p className="text-sm leading-relaxed text-ink-muted">รอ กบข. ยืนยันจองก่อน core/port จึงเป็นสถานะใช้งาน และจึงผูกสัญญาได้</p>}
      {row.noContract && (
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-border bg-muted px-3 py-2.5">
          <p className="min-w-0 flex-1 basis-44 text-sm leading-relaxed">
            <span className="font-medium">ไม่ต้องทำสัญญา</span>
            {row.noContractReason && <span className="text-ink-muted"> — {row.noContractReason}</span>}
          </p>
          {editable && <UnmarkNoContractButton id={row.id} />}
        </div>
      )}
      {deciding && (
        <div className="flex flex-col gap-3 rounded-control border border-brand-purple/40 bg-brand-purple-soft px-4 py-3.5">
          <p className="text-sm leading-relaxed">เมื่อกดยืนยันการจอง สถานะจะเปลี่ยนเป็น รอเชื่อมต่อใช้งาน</p>
          <div className="flex flex-wrap items-start justify-end gap-2">
            <button type="button" onClick={() => setRejecting(true)} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "text-danger")}>
              ปฏิเสธการจอง
            </button>
            <DatePopoverButton
              orgName={row.orgName}
              label="ยืนยันการจอง"
              fieldLabel="แผนการเชื่อมต่อใช้งาน"
              action={confirmReservation.bind(null, row.id)}
              pendingLabel="กำลังยืนยัน…"
              optional
            />
          </div>
          <SidePanel open={rejecting} onClose={() => setRejecting(false)} eyebrow={row.orgName} title="ไม่รับการจอง">
            {rejecting && <RejectForm id={row.id} onDone={() => setRejecting(false)} />}
          </SidePanel>
        </div>
      )}
      {editable && row.status === "CONFIRMED" && row.suggestions.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="สัญญาที่รอระบุ core">
          {row.suggestions.map((g) => (
            <li key={g.href} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-brand-gold/50 bg-brand-gold/10 px-3 py-2.5">
              <p className="min-w-0 flex-1 basis-44 text-sm leading-relaxed">
                แนะนำ: สัญญา <span className="font-semibold">{g.contractNo}</span> ของบริษัทนี้ รอระบุ <span className="font-semibold tabular-nums">{g.pending}</span> core
              </p>
              <Link href={g.href} className={cn(buttonVariants({ size: "lg" }), "shrink-0")}>
                ผูกด้วย core {g.cores.join(", ")}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {(row.files.length > 0 || editable) && (
        <div className="border-t border-divider pt-3">
          <SegmentFiles
            compact
            route={row.orgName}
            subject={row.observed ? "การใช้งาน" : "การจอง"}
            files={row.files}
            canEdit={editable}
            actions={{ attach: attachReservationFile.bind(null, row.id), update: updateReservationFile.bind(null, row.id), remove: deleteReservationFile.bind(null, row.id) }}
          />
        </div>
      )}
      {(canConnect || canMarkNoContract || manageable) && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-3">
          {canConnect && <CancelConnectionButton reservationId={row.id} orgName={row.orgName} />}
          {canConnect && (
            <DatePopoverButton
              orgName={row.orgName}
              label="เชื่อมต่อใช้งาน"
              fieldLabel="วันที่เชื่อมต่อใช้งาน"
              initial={toBEText(row.connectDate)}
              action={connectReservation.bind(null, row.id)}
              pendingLabel="กำลังบันทึก…"
            />
          )}
          {canMarkNoContract && (
            <>
              <button type="button" onClick={() => setMarkingNoContract(true)} className={buttonVariants({ variant: "outline", size: "sm" })}>
                ไม่ต้องทำสัญญา
              </button>
              <SidePanel open={markingNoContract} onClose={() => setMarkingNoContract(false)} eyebrow={row.orgName} title="ไม่ต้องทำสัญญา">
                {markingNoContract && <NoContractForm id={row.id} onDone={() => setMarkingNoContract(false)} />}
              </SidePanel>
            </>
          )}
          {manageable && (
            <>
              <button type="button" onClick={() => setEditing(true)} className={outlineLg}>
                แก้ไข
              </button>
              {!row.observed && <CancelReservationButton reservationId={row.id} orgName={row.orgName} />}
              <SidePanel open={editing} onClose={() => setEditing(false)} eyebrow={row.orgName} title="แก้ไขการจอง">
                {editing && (
                  <ReservationForm
                    action={updateReservation.bind(null, row.id)}
                    customers={customers}
                    observed={row.observed}
                    initial={{ requesterName: row.requesterName, phone: row.phone, orgKind: row.orgKind, orgName: row.orgName, customerId: row.customerId, reason: row.reason }}
                    header={<ItemChecklist items={row.items.filter((i) => i.open)} />}
                    submitLabel="บันทึก"
                    onDone={() => setEditing(false)}
                  />
                )}
              </SidePanel>
            </>
          )}
        </div>
      )}
    </article>
  );
}

type DateAction = (prev: FormState, fd: FormData) => Promise<FormState>;
type DatePopoverProps = {
  orgName: string;
  /** ข้อความบนปุ่ม + หัวป๊อปอัป + ปุ่มบันทึก */
  label: string;
  fieldLabel: string;
  /** ค่าเริ่มต้นในช่อง (ว/ด/ปปปป พ.ศ.) */
  initial?: string;
  action: DateAction;
  pendingLabel: string;
  /** ปุ่มบนการ์ดแบบ outline (เช่น "เชื่อมต่อใช้งาน") หรือปุ่มหลัก */
  outline?: boolean;
  /** เว้นว่างได้ (ยังไม่ทราบแผนเชื่อมต่อใช้งาน) */
  optional?: boolean;
};

/** ปุ่มที่กดแล้วเด้งป๊อปอัปใกล้ปุ่มให้ระบุวันที่ (ยืนยันการจอง = แผนเชื่อมต่อ, เชื่อมต่อใช้งาน = วันที่เชื่อมต่อจริง) ก่อนบันทึก */
function DatePopoverButton(p: DatePopoverProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className={buttonVariants({ size: "sm", variant: p.outline ? "outline" : "default" })}>{p.label}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="top" align="end" sideOffset={8} className="z-[60]">
          <Popover.Popup className="w-[min(360px,calc(100vw-2rem))] origin-(--transform-origin) overflow-hidden rounded-card bg-popover text-sm shadow-[0_18px_48px_-10px_rgba(14,42,71,0.45)] ring-1 ring-border transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
            {open && <DateForm {...p} onDone={() => setOpen(false)} />}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** ระบุวันที่ (พิมแบบ ว/ด/ปปปป พ.ศ.) — เซิร์ฟเวอร์แปลงเป็น ค.ศ. และตรวจความถูกต้อง */
function DateForm({ orgName, label, fieldLabel, initial = "", action, pendingLabel, optional = false, onDone }: DatePopoverProps & { onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex flex-col">
      <div className="flex items-start gap-3 border-b border-divider bg-brand-purple-soft px-4 py-3.5">
        <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-purple/15 text-primary">
          <CalendarCheck className="size-4" />
        </span>
        <div className="min-w-0">
          <Popover.Title className="font-semibold text-primary">{label}</Popover.Title>
          <Popover.Description className="mt-0.5 break-words text-xs text-ink-muted">{orgName}</Popover.Description>
        </div>
      </div>
      <div className="flex flex-col gap-3 px-4 py-3.5">
        <FormMessage message={state.message} />
        <Field id="connectDate" label={fieldLabel} required={!optional} error={e.connectDate}>
          <BeDateInput id="connectDate" name="connectDate" initial={initial} />
        </Field>
        <p className="-mt-2 text-xs text-ink-muted">
          ว/ด/ปปปป (พ.ศ.){optional && " · ยังไม่ทราบแผน เว้นว่างไว้ได้"}
        </p>
      </div>
      <div className="flex justify-end gap-2 border-t border-divider px-4 py-3">
        <Popover.Close className={buttonVariants({ variant: "outline", size: "sm" })}>ยกเลิก</Popover.Close>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "sm" })}>
          {pending ? pendingLabel : label}
        </button>
      </div>
    </form>
  );
}

/** บริษัทนี้ไม่ต้องทำสัญญา — ต้องระบุเหตุผล; core/port คงเดิม แค่ไม่ต้องรอผูกสัญญา */
function NoContractForm({ id, onDone }: { id: string; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(markNoContract.bind(null, id), {});
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm leading-relaxed text-ink-muted">core/port ยังเป็นของบริษัทนี้เหมือนเดิม แต่จะไม่ถูกนับว่า “รอผูกสัญญา” — ยกเลิกการยกเว้นภายหลังได้</p>
        <Field id="note" label="เหตุผลที่ไม่ต้องทำสัญญา" required error={e.note}>
          <textarea {...fieldProps("note", e.note)} rows={3} maxLength={500} placeholder="เช่น หน่วยงานในเครือที่ไม่ต้องมีสัญญาเช่า / ใช้ตามข้อตกลงเดิม" className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={outlineLg}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}

/** ยกเลิกการยกเว้น — กลับไปรอผูกสัญญา */
function UnmarkNoContractButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState<FormState>(() => unmarkNoContract(id), {});
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <button type="submit" disabled={pending} className={outlineLg}>
        {pending ? "กำลังบันทึก…" : "ยกเลิกการยกเว้น"}
      </button>
      {state.message && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
    </form>
  );
}

/** ไม่รับการจอง — ต้องระบุเหตุผล (แจ้ง กบท.) */
function RejectForm({ id, onDone }: { id: string; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(rejectReservation.bind(null, id), {});
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm text-ink-muted">core/port ที่จองไว้จะกลับเป็นว่าง และ กบท. จะได้รับแจ้งพร้อมเหตุผล</p>
        <Field id="note" label="เหตุผลที่ไม่รับ" required error={e.note}>
          <textarea {...fieldProps("note", e.note)} rows={3} maxLength={500} placeholder="เช่น core ชำรุด / ต้องสำรองไว้ใช้งานระบบป้องกัน" className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={outlineLg}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={cn(buttonVariants({ size: "lg" }), "bg-danger text-white hover:bg-danger/85")}>
          {pending ? "กำลังบันทึก…" : "ไม่รับการจอง"}
        </button>
      </div>
    </form>
  );
}

/** รายการที่ยังจองอยู่ — เอาติ๊กออก = ยกเลิกจองรายการนั้นตอนบันทึก (ส่งเป็น hidden "remove") */
function ItemChecklist({ items }: { items: ReservationItem[] }) {
  const [removed, setRemoved] = useState<string[]>([]);
  if (!items.length) return null;
  const toggle = (id: string) => setRemoved((r) => (r.includes(id) ? r.filter((x) => x !== id) : [...r, id]));
  const all = removed.length === items.length;
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">รายการที่จอง</legend>
      <p className="text-sm text-ink-muted">เอาติ๊กออกเพื่อยกเลิกจองรายการนั้น (กลับเป็นว่างเมื่อกดบันทึก)</p>
      {items.map((it) => (
        <label
          key={it.id}
          className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-input bg-surface px-3.5 py-2 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-focus-visible:ring-2 has-focus-visible:ring-ring"
        >
          <input type="checkbox" checked={!removed.includes(it.id)} onChange={() => toggle(it.id)} className="size-4 shrink-0 accent-primary" />
          <span className={cn("min-w-0 break-words", removed.includes(it.id) && "text-ink-muted line-through")}>{it.label}</span>
        </label>
      ))}
      {removed.map((id) => (
        <input key={id} type="hidden" name="remove" value={id} />
      ))}
      {all && (
        <p role="status" className="rounded-control border border-danger/40 bg-danger/5 px-3 py-2 text-sm text-danger">
          เอาออกทุกรายการ — บันทึกแล้วการจองนี้จะเป็น “ยกเลิก”
        </p>
      )}
    </fieldset>
  );
}

/** ประเภทของใบที่ยังถือ core/port — แยกด้วยสีป้าย: รอยืนยัน (ม่วง) · จองยืนยันแล้วรอผูกสัญญา (ทอง) · บริษัทใช้งานอยู่แล้ว (น้ำเงินเข้ม) */
const kindOf = (r: ReservationRow) =>
  r.noContract
    ? { text: "ใช้งาน · ไม่ต้องทำสัญญา", tone: "border-border bg-muted text-ink", dot: "bg-ink-subtle", order: 3 }
    : r.observed
      ? { text: "ใช้งานอยู่ · รอผูกสัญญา", tone: CORE_CELL.IN_USE, dot: CORE_DOT.IN_USE, order: 2 }
      : r.status === "OPEN"
      ? { text: "รอ กบข. ยืนยันจอง", tone: CORE_CELL.RESERVED, dot: CORE_DOT.RESERVED, order: 0 }
      : { text: "รอเชื่อมต่อใช้งาน", tone: CORE_CELL.PENDING, dot: CORE_DOT.PENDING, order: 1 };

/** สรุปสถานะที่เกิดขึ้น (นับใบ) ตามลำดับงาน — แสดงเฉพาะสถานะที่มี ไม่มี "ว่าง" */
function KindSummary({ rows, companyCount = 0 }: { rows: ReservationRow[]; companyCount?: number }) {
  const groups = new Map<string, { text: string; dot: string; order: number; count: number }>();
  for (const r of rows) {
    const k = kindOf(r);
    groups.set(k.text, { text: k.text, dot: k.dot, order: k.order, count: (groups.get(k.text)?.count ?? 0) + 1 });
  }
  if (companyCount > 0) groups.set("บริษัทใช้งาน", { text: "บริษัทใช้งาน", dot: CORE_DOT.IN_USE, order: 4, count: companyCount });
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted" aria-label="สรุปสถานะการจองและการใช้งาน">
      {[...groups.values()]
        .sort((a, b) => a.order - b.order)
        .map((g) => (
          <li key={g.text} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", g.dot)} />
            {g.text} <span className="font-semibold text-ink tabular-nums">{g.count}</span>
          </li>
        ))}
    </ul>
  );
}

/** core/port ที่ กฟภ. ใช้งาน (ไม่มีใบจอง) — แถวอ่านอย่างเดียวท้ายรายการ: ชื่อผู้ใช้/ระบบงาน + core/port ที่ใช้ */
/** แถวใช้งานจริงท้ายรายการ (อ่านอย่างเดียว): ค่าเริ่มต้น = กฟภ. ใช้งาน; kind "COMPANY" = บริษัทใช้งาน */
export type PeaUse = { name: string | null; at: string; kind?: "COMPANY"; /** สัญญาที่ผูกแล้ว — แสดงใต้ป้ายสถานะ */ contract?: { id: string; no: string } | null; /** ใบจอง/บันทึกใช้งานที่ port นี้อยู่ — ถ้าใบนั้นแสดงเป็นแถวอยู่แล้วจะไม่แสดงซ้ำ */ reservationId?: string | null };

/**
 * ใบที่ยังถือ core/port (หน้าเส้นทาง/อุปกรณ์) เป็นรายการสรุปแถวละใบ มีป้ายประเภทท้ายแถว —
 * กดแถวเพื่อดูรายละเอียดและจัดการ (ยืนยัน/แก้ไข/ยกเลิก/แนบไฟล์/ผูกสัญญา) ในแผงข้าง; ไม่มีแถว → ไม่แสดง
 */
export function OpenReservationsSection({ rows, customers, canEdit, mayConfirm, viewerId, peaUsers = [] }: { rows: ReservationRow[]; customers: Customers; canEdit: boolean; mayConfirm: boolean; viewerId: string; peaUsers?: PeaUse[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  // เรียงตามงานที่ต้องทำก่อน: รอยืนยัน → รอผูกสัญญา → บริษัทใช้งาน
  const open = rows.filter(isActive).sort((a, b) => kindOf(a).order - kindOf(b).order);
  if (open.length === 0 && peaUsers.length === 0) return null;
  // port ที่อยู่ในใบที่แสดงเป็นแถวด้านบนแล้ว ไม่แสดงซ้ำเป็นผู้ใช้งาน
  peaUsers = peaUsers.filter((u) => !u.reservationId || !open.some((r) => r.id === u.reservationId));
  const companyCount = peaUsers.filter((u) => u.kind === "COMPANY").length;
  const picked = open.find((r) => r.id === openId) ?? null; // ยกเลิก/ผูกสัญญาแล้วแถวหาย → แผงปิดเอง
  return (
    <section aria-labelledby="open-reservations-title" className="flex flex-col gap-2">
      <h2 id="open-reservations-title" className="text-lg font-semibold">
        การจองและการใช้งาน
      </h2>
      {(open.length > 0 || companyCount > 0) && <KindSummary rows={open} companyCount={companyCount} />}
      <ul className="divide-y divide-divider overflow-hidden rounded-card border border-border bg-card shadow-card">
        {open.map((r) => {
          const kind = kindOf(r);
          return (
            <li key={r.id}>
              <button type="button" onClick={() => setOpenId(r.id)} className="flex min-h-14 w-full items-center gap-3 px-4 py-2.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.orgName}</span>
                  <span className="block truncate text-sm text-ink-muted tabular-nums">{r.items.map((it) => it.label.split(" · ")[0]).join(", ")}</span>
                </span>
                <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-medium whitespace-nowrap", kind.tone)}>{kind.text}</span>
                <ChevronRight className="size-4 shrink-0 text-ink-subtle" aria-hidden="true" />
              </button>
            </li>
          );
        })}
        {peaUsers.map((u, i) => (
          <li key={`pea-${i}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5">
            <span className="min-w-0 flex-1">
              <span className={cn("block truncate font-medium", !u.name && "text-ink-muted")}>{u.name ?? "ไม่ระบุผู้ใช้"}</span>
              <span className="block truncate text-sm text-ink-muted tabular-nums">{u.at}</span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-0.5">
              <span className={cn("inline-flex h-6 items-center rounded-full border px-2.5 text-xs font-medium whitespace-nowrap", u.kind === "COMPANY" ? CORE_CELL.IN_USE : CORE_CELL.PEA_INTERNAL)}>{u.kind === "COMPANY" ? "บริษัทใช้งาน" : "กฟภ. ใช้งาน"}</span>
              {u.contract && (
                <Link href={`/contracts/${u.contract.id}`} className="rounded-control text-sm text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  สัญญา {u.contract.no}
                </Link>
              )}
            </span>
          </li>
        ))}
      </ul>
      <SidePanel open={picked !== null} onClose={() => setOpenId(null)} eyebrow={picked ? kindOf(picked).text : undefined} title={picked?.orgName ?? "การจอง"}>
        {picked && (
          <div className={panelBody}>
            <ReservationCard row={picked} customers={customers} canEdit={canEdit} mayConfirm={mayConfirm} viewerId={viewerId} short flat />
          </div>
        )}
      </SidePanel>
    </section>
  );
}
