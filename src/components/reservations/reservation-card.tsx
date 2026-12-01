"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { attachReservationFile, cancelReservation, confirmReservation, deleteReservationFile, markNoContract, rejectReservation, unmarkNoContract, updateReservation, updateReservationFile, type FormState } from "@/app/(app)/reservations/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { CORE_CELL } from "@/components/fiber/core-tone";
import { SegmentFiles } from "@/components/fiber/segment-files";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { formatDateTimeBE } from "@/lib/format";
import { ORG_KIND_LABEL, reservationStatusText } from "@/lib/reservations/labels";
import type { ReservationItem, ReservationRow } from "@/lib/reservations/load";
import { cn } from "@/lib/utils";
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
  flat = false,
  short = false,
}: {
  row: ReservationRow;
  customers: Customers;
  canEdit: boolean;
  /** กบข./กดส.: ยืนยัน/ไม่รับใบที่รอยืนยัน */
  mayConfirm: boolean;
  flat?: boolean;
  /** อยู่ในหน้าของเส้นทาง/อุปกรณ์นั้นอยู่แล้ว — แสดงรายการแค่ "core 1" ไม่ซ้ำชื่อเส้นทาง */
  short?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [markingNoContract, setMarkingNoContract] = useState(false);
  const editable = canEdit && isActive(row);
  // บริษัทภายนอกที่ใช้อยู่/ยืนยันแล้ว แต่ไม่อยู่ในกลุ่มที่ต้องทำสัญญา — ตั้งเป็น "ไม่ต้องทำสัญญา" ได้ (ยกเลิกภายหลังได้)
  const canMarkNoContract = editable && row.status === "CONFIRMED" && row.orgKind === "EXTERNAL" && !row.noContract;
  const deciding = mayConfirm && row.status === "OPEN";

  return (
    <article className={cn("flex flex-col gap-3", !flat && "rounded-card border border-border bg-card px-4 py-4 shadow-card")}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className={cn("font-semibold break-words", flat && "text-lg")}>{row.orgName}</h3>
          <p className="text-sm text-ink-muted">{ORG_KIND_LABEL[row.orgKind]}</p>
        </div>
        <StatusBadge row={row} />
      </div>
      <p className="text-sm break-words">
        {row.observed ? "ผู้บันทึก" : "ผู้ขอ"} {row.requesterName}
        {row.phone && <span className="text-ink-muted"> · {row.phone}</span>}
      </p>
      <p className="text-sm break-words whitespace-pre-line text-ink-muted">{row.reason}</p>
      {row.status === "OPEN" && !mayConfirm && <p className="text-sm text-ink-muted">รอ กบข./กดส. ยืนยันก่อน core/port จึงเป็นสถานะใช้งาน และจึงผูกสัญญาได้</p>}
      {row.confirmedAt && (
        <p className="text-sm text-ink-muted">{row.observed ? `บันทึกการใช้งานเมื่อ ${formatDateTimeBE(row.confirmedAt)} โดย ${row.confirmedBy ?? "-"}` : `กบข./กดส. ยืนยันแล้วเมื่อ ${formatDateTimeBE(row.confirmedAt)}`}</p>
      )}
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
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-brand-purple/40 bg-brand-purple-soft px-3 py-2.5">
          <p className="min-w-0 flex-1 basis-44 text-sm">ยืนยันแล้ว: ภายใน → กฟภ. ใช้งาน, ภายนอก → บริษัทใช้งาน (รอผูกสัญญา)</p>
          <ConfirmButton id={row.id} />
          <button type="button" onClick={() => setRejecting(true)} className={cn(outlineLg, "text-danger")}>
            ไม่รับ
          </button>
          <SidePanel open={rejecting} onClose={() => setRejecting(false)} eyebrow={row.orgName} title="ไม่รับการจอง">
            {rejecting && <RejectForm id={row.id} onDone={() => setRejecting(false)} />}
          </SidePanel>
        </div>
      )}
      {row.contract && (
        <p className="text-sm">
          สัญญา{" "}
          <Link href={`/contracts/${row.contract.id}`} className={cn(link, "font-medium")}>
            {row.contract.contractNo}
          </Link>
        </p>
      )}
      {editable && row.status === "CONFIRMED" && row.suggestions.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="สัญญาที่รอระบุ core">
          {row.suggestions.map((g) => (
            <li key={g.href} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-control border border-brand-gold/50 bg-brand-gold/10 px-3 py-2.5">
              <p className="min-w-0 flex-1 basis-44 text-sm leading-relaxed">
                แนะนำ: สัญญา <span className="font-semibold">{g.contractNo}</span> ของคู่สัญญานี้ รอระบุ <span className="font-semibold tabular-nums">{g.pending}</span> core
              </p>
              <Link href={g.href} className={cn(buttonVariants({ size: "lg" }), "shrink-0")}>
                ผูกด้วย core {g.cores.join(", ")}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {row.items.length > 0 && (
        <div className="flex flex-col gap-1.5 border-t border-divider pt-3 text-sm">
          <h4 className="font-medium">
            {row.observed ? "รายการที่ใช้งาน" : "รายการที่จอง"} <span className="tabular-nums">{row.items.length}</span> รายการ
          </h4>
          <ul className="flex flex-col gap-1.5">
            {row.items.map((it) => (
              <li key={it.id}>
                <Link href={it.href} className={cn(link, "break-words")}>
                  {short ? it.label.split(" · ")[0] : it.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(row.files.length > 0 || editable) && (
        <SegmentFiles
          route={row.orgName}
          subject={row.observed ? "การใช้งาน" : "การจอง"}
          files={row.files}
          canEdit={editable}
          actions={{ attach: attachReservationFile.bind(null, row.id), update: updateReservationFile.bind(null, row.id), remove: deleteReservationFile.bind(null, row.id) }}
        />
      )}
      {editable && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-3">
          {canMarkNoContract && (
            <>
              <button type="button" onClick={() => setMarkingNoContract(true)} className={outlineLg}>
                ไม่ต้องทำสัญญา
              </button>
              <SidePanel open={markingNoContract} onClose={() => setMarkingNoContract(false)} eyebrow={row.orgName} title="ไม่ต้องทำสัญญา">
                {markingNoContract && <NoContractForm id={row.id} onDone={() => setMarkingNoContract(false)} />}
              </SidePanel>
            </>
          )}
          <button type="button" onClick={() => setEditing(true)} className={outlineLg}>
            แก้ไข
          </button>
          {!row.observed && <CancelButton id={row.id} />}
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
        </div>
      )}
    </article>
  );
}

/** ปุ่มยืนยันการจองทั้งใบ (กบข./กดส.) */
function ConfirmButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState<FormState>(() => confirmReservation(id), {});
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
        {pending ? "กำลังยืนยัน…" : "ยืนยันการจอง"}
      </button>
      {state.message && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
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

/** ยกเลิกใบทันที (core/port ที่ยังไม่ผูกสัญญากลับเป็นว่าง; ประวัติอยู่ใน audit log) */
function CancelButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState<FormState>(() => cancelReservation(id), {});
  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <button type="submit" disabled={pending} className={cn(outlineLg, "text-danger")}>
        {pending ? "กำลังยกเลิก…" : "ยกเลิกการจอง"}
      </button>
      {state.message && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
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
    ? { text: "ใช้งาน · ไม่ต้องทำสัญญา", tone: "border-border bg-muted text-ink", order: 3 }
    : r.observed
      ? { text: "ใช้งานอยู่ · รอผูกสัญญา", tone: CORE_CELL.IN_USE, order: 2 }
      : r.status === "OPEN"
      ? { text: "รอ กบข. ยืนยัน", tone: CORE_CELL.RESERVED, order: 0 }
      : { text: "จอง · รอผูกสัญญา", tone: "border-brand-gold/60 bg-brand-gold/15 text-ink", order: 1 };

/**
 * ใบที่ยังถือ core/port (หน้าเส้นทาง/อุปกรณ์) เป็นรายการสรุปแถวละใบ มีป้ายประเภทท้ายแถว —
 * กดแถวเพื่อดูรายละเอียดและจัดการ (ยืนยัน/แก้ไข/ยกเลิก/แนบไฟล์/ผูกสัญญา) ในแผงข้าง; ไม่มีแถว → ไม่แสดง
 */
export function OpenReservationsSection({ rows, customers, canEdit, mayConfirm }: { rows: ReservationRow[]; customers: Customers; canEdit: boolean; mayConfirm: boolean }) {
  const [openId, setOpenId] = useState<string | null>(null);
  // เรียงตามงานที่ต้องทำก่อน: รอยืนยัน → รอผูกสัญญา → บริษัทใช้งาน
  const open = rows.filter(isActive).sort((a, b) => kindOf(a).order - kindOf(b).order);
  if (open.length === 0) return null;
  const picked = open.find((r) => r.id === openId) ?? null; // ยกเลิก/ผูกสัญญาแล้วแถวหาย → แผงปิดเอง
  return (
    <section aria-labelledby="open-reservations-title" className="flex flex-col gap-2">
      <h2 id="open-reservations-title" className="text-lg font-semibold">
        การจองและการใช้งาน {open.length} รายการ
      </h2>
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
      </ul>
      <SidePanel open={picked !== null} onClose={() => setOpenId(null)} eyebrow={picked ? kindOf(picked).text : undefined} title={picked?.orgName ?? "การจอง"}>
        {picked && (
          <div className={panelBody}>
            <ReservationCard row={picked} customers={customers} canEdit={canEdit} mayConfirm={mayConfirm} short flat />
          </div>
        )}
      </SidePanel>
    </section>
  );
}
