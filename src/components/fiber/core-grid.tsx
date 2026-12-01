"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { setCoreStatus, setCoreStatuses, type FormState } from "@/app/(app)/fiber/actions";
import { createCoreReservation, createObservedCoreUsage, moveReservedCore, releaseReservationItem, type FormState as ReservationState } from "@/app/(app)/reservations/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { ReservationForm } from "@/components/reservations/reservation-form";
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

type Customers = { id: string; companyName: string }[];

/** core ที่ใบจองถืออยู่โดยยังไม่มีสัญญา (รอยืนยัน = จอง, ยืนยันแล้ว = ใช้งาน) */
const heldOf = (c: CoreCell) => (c.reservation && !c.holder && (c.status === "RESERVED" || c.status === "IN_USE") ? c.reservation : null);
/** core ของใบที่ยังรอ กบข. ยืนยัน */
const isPending = (c: CoreCell) => c.status === "RESERVED" && !!c.reservation;

const cellLabel = (c: CoreCell) =>
  `core ${c.number} — ${CORE_STATUS_LABEL[c.status]}${c.holder ? ` · ${c.holder.companyName} (${c.holder.contractNo})` : c.usedBy ? ` · ${c.usedBy}` : ""}${isPending(c) ? " · รอ กบข. ยืนยัน" : ""}`;

/** core ว่างที่ไม่ผูกสัญญา — จองได้ / ย้ายการจองไปได้ */
const isFree = (c: CoreCell) => c.status === "FREE" && !c.holder;

const REASON_HINT: Partial<Record<CoreStatus, string>> = {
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

const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/**
 * core ทุกแกนของเส้นทาง ลงสีตามสถานะ (REQUIREMENTS §7) — กดดูรายละเอียดราย core
 * กบท. กำหนดสถานะได้เฉพาะ core ที่ไม่ได้ผูกกับสัญญา; "รอระบุ" ไม่มีเลข จึงไม่อยู่ในตารางนี้ (แสดงเป็นกล่องแยก)
 * canReserve (กบท./กบข./กดส.): จอง 1 core: กด core → "กำหนดสถานะ" เลือก "จอง"; หลาย core: ปุ่ม "เลือกหลาย core" → กำหนดสถานะ/จองพร้อมกัน (กบท. ตั้งสถานะได้ทุกแบบ, กบข./กดส. จองเท่านั้น)
 */
export function CoreGrid({
  segmentId,
  cells,
  counts,
  canSetStatus,
  canReserve,
  customers,
}: {
  segmentId: string;
  cells: CoreCell[];
  counts: CoreCounts;
  canSetStatus: boolean;
  canReserve: boolean;
  customers: Customers;
}) {
  const [openNo, setOpenNo] = useState<number | null>(null);
  const selected = cells.find((c) => c.number === openNo) ?? null;
  const [picking, setPicking] = useState(false);
  const [rawPicks, setPicks] = useState<number[]>([]);
  // เลือกได้: core ว่าง (จองได้) หรือ — ถ้ากำหนดสถานะได้ — core ที่ไม่ผูกสัญญา/ไม่ถูกจอง; ที่เลือกแล้วแต่เลือกไม่ได้อีกหลัง refresh (คนอื่นจอง/ผูกไปก่อน) ไม่นับและไม่ส่ง
  const pickable = (c: CoreCell) => isFree(c) || (canSetStatus && !c.holder && !heldOf(c));
  const picks = rawPicks.filter((n) => cells.some((c) => c.number === n && pickable(c)));
  const [reserving, setReserving] = useState(false);
  // เลข core ที่เลือก ณ ตอนเปิดแผง — บันทึกสำเร็จแล้ว core ไม่ว่างอีก picks จะว่างระหว่างรอปิดแผง จึงใช้ตัวนี้แทน
  const [bulkNumbers, setBulkNumbers] = useState<number[]>([]);

  const togglePicking = () => {
    setPicking((p) => !p);
    setPicks([]);
  };
  const togglePick = (n: number) => setPicks((p) => (p.includes(n) ? p.filter((x) => x !== n) : [...p, n].sort((a, b) => a - b)));
  const reserved = () => {
    setReserving(false);
    setPicking(false);
    setPicks([]);
  };

  return (
    <>
      {canReserve && (
        <div className="mb-3 flex justify-end">
          <button type="button" aria-pressed={picking} onClick={togglePicking} className={cn(buttonVariants({ variant: "outline", size: "lg" }), picking && "border-brand-purple bg-brand-purple-soft text-primary")}>
            {picking ? "เลิกเลือก" : "เลือกหลาย core"}
          </button>
        </div>
      )}

      <ul className={coreGridCls} aria-label={picking ? "เลือก core ที่จะกำหนดสถานะ" :`core ทั้ง ${cells.length} แกน`}>
        {cells.map((c) => {
          if (!picking)
            return (
              <li key={c.number}>
                <button
                  type="button"
                  onClick={() => setOpenNo(c.number)}
                  aria-label={cellLabel(c)}
                  title={cellLabel(c)}
                  className={cn(coreCellCls, CORE_CELL[c.status], focusRing, "transition-shadow hover:shadow-card-hover")}
                >
                  {c.number}
                </button>
              </li>
            );
          const free = pickable(c);
          const on = picks.includes(c.number);
          return (
            <li key={c.number}>
              <button
                type="button"
                aria-pressed={free ? on : undefined}
                disabled={!free}
                onClick={() => togglePick(c.number)}
                aria-label={free ? `core ${c.number}` : `${cellLabel(c)} — เลือกไม่ได้`}
                title={free ? `core ${c.number}` : cellLabel(c)}
                className={cn(
                  coreCellCls,
                  focusRing,
                  on ? cn(CORE_CELL.RESERVED, "ring-2 ring-brand-purple") : free ? cn(CORE_CELL[c.status], "hover:border-brand-purple") : cn(CORE_CELL[c.status], "cursor-not-allowed opacity-45"),
                )}
              >
                {c.number}
              </button>
            </li>
          );
        })}
      </ul>

      {picking && (
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-control border border-brand-purple/40 bg-brand-purple-soft px-4 py-3">
          <p className="min-w-0 flex-1 basis-48 text-sm tabular-nums" aria-live="polite">
            {picks.length ? (
              <>
                เลือกแล้ว <span className="font-semibold text-primary">{picks.length}</span> core <span className="text-ink-muted">· core {picks.join(", ")}</span>
              </>
            ) : (
              <span className="text-ink-muted">กดเลือก core ที่จะกำหนดสถานะหรือจอง (core ตามสัญญาและที่ถูกจองเลือกไม่ได้)</span>
            )}
          </p>
          <button type="button" disabled={!picks.length} onClick={() => { setBulkNumbers(picks); setReserving(true); }} className={buttonVariants({ size: "lg" })}>
            กำหนดสถานะ {picks.length} core
          </button>
        </div>
      )}

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-muted">
        {LEGEND.filter((l) => counts[l.key] > 0 || l.status === "IN_USE" || l.status === "FREE").map((l) => (
          <li key={l.status} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn("size-3 rounded-[4px]", CORE_DOT[l.status], l.status === "FREE" && "border border-ink-subtle/50 bg-surface")} />
            {CORE_STATUS_LABEL[l.status]} <span className="font-semibold text-ink tabular-nums">{counts[l.key]}</span>
          </li>
        ))}
      </ul>

      <SidePanel open={selected !== null} onClose={() => setOpenNo(null)} eyebrow="รายละเอียด core" title={selected ? `core ${selected.number}` : "core"}>
        {selected && (
          // key รวมสถานะ — ปล่อย/ย้ายการจองแล้วฟอร์มเริ่มใหม่ตามสถานะใหม่
          <CorePanel
            key={`${selected.number}:${selected.status}`}
            segmentId={segmentId}
            cell={selected}
            cells={cells}
            canSetStatus={canSetStatus}
            canReserve={canReserve}
            customers={customers}
            onDone={() => setOpenNo(null)}
          />
        )}
      </SidePanel>

      {canReserve && (
        <SidePanel open={reserving} onClose={() => setReserving(false)} eyebrow={`core ${bulkNumbers.join(", ")}`} title="กำหนดสถานะหลาย core">
          {reserving && <BulkPanel segmentId={segmentId} numbers={bulkNumbers}cells={cells} canSetStatus={canSetStatus} canReserve={canReserve} customers={customers} onDone={reserved} />}
        </SidePanel>
      )}
    </>
  );
}

function CorePanel({
  segmentId,
  cell,
  cells,
  canSetStatus,
  canReserve,
  customers,
  onDone,
}: {
  segmentId: string;
  cell: CoreCell;
  cells: CoreCell[];
  canSetStatus: boolean;
  canReserve: boolean;
  customers: Customers;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(setCoreStatus.bind(null, segmentId, cell.number), {});
  // core ที่ใบจองถืออยู่ (รอยืนยัน/ยืนยันแล้วไม่มีสัญญา) — เปลี่ยนสถานะที่นี่ไม่ได้ (server ก็ปฏิเสธ) จัดการผ่านการจองแทน
  const held = heldOf(cell);
  const waiting = isPending(cell);
  const editable = canSetStatus && !cell.holder && !held;
  // จอง = ตัวเลือกหนึ่งของ "กำหนดสถานะ" (เฉพาะ core ว่างที่ไม่ผูกสัญญา)
  const reservable = canReserve && isFree(cell);

  // ค่าในฟอร์มเป็น state — ส่งไม่ผ่านแล้วค่าที่กรอกยังอยู่; สถานะเดิมที่ตั้งจากหน้านี้ไม่ได้ (จองแบบเก่า) → ยังไม่เลือก
  const [status, setStatus] = useState<CoreStatus | "RESERVE" | "OBSERVED" | null>(editable ? (SETTABLE_CORE_STATUSES.includes(cell.status) ? cell.status : null) : "RESERVE");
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
      {held ? (
        <>
          <div>
            <dt className="mb-1 text-sm text-ink-muted">หน่วยงานที่จอง</dt>
            <dd className="font-medium break-words">{held.orgName}</dd>
          </div>
          <div>
            <dt className="mb-1 text-sm text-ink-muted">ผู้ขอจอง</dt>
            <dd className="break-words">{held.requesterName}</dd>
          </div>
          {held.phone && (
            <div>
              <dt className="mb-1 text-sm text-ink-muted">เบอร์ติดต่อ</dt>
              <dd className="tabular-nums">{held.phone}</dd>
            </div>
          )}
          <div>
            <dt className="mb-1 text-sm text-ink-muted">เหตุผลการจอง</dt>
            <dd className="break-words whitespace-pre-line">{held.reason}</dd>
          </div>
        </>
      ) : (
        <>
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
        </>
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

  if (held) {
    const manage = canReserve && cell.id;
    return (
      <>
        <div className={panelBody}>
          <p className="rounded-control bg-brand-purple-soft px-4 py-3 text-sm leading-relaxed text-ink-muted">
            {waiting ? "รอ กบข./กดส. ยืนยันการจอง — ยืนยันหรือไม่รับได้จากปุ่ม “การจอง”" : "กบข./กดส. ยืนยันแล้ว — core นี้ใช้งานอยู่ รอ กบท. ผูกสัญญา"}
          </p>
          {info}
          {canReserve && waiting && <MoveReserved segmentId={segmentId} from={cell.number} cells={cells} onDone={onDone} />}
        </div>
        <div className={panelFooter}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
          {manage && (
            <ConfirmDelete
              action={() => releaseReservationItem(held.id, manage)}
              title={`ยกเลิกจอง core ${cell.number}?`}
              description={`core ${cell.number} จะกลับเป็นว่าง — ประวัติยังอยู่ใน audit log`}
              trigger={<Trash2 className="size-5" aria-hidden="true" />}
              triggerLabel={`ยกเลิกจอง core ${cell.number}`}
              confirmLabel="ยืนยันยกเลิกจอง"
              pendingLabel="กำลังยกเลิก…"
              dismissLabel="ปิด"
              triggerClassName={cn(buttonVariants({ variant: "outline", size: "icon-lg" }), "text-danger hover:text-danger")}
            />
          )}
        </div>
      </>
    );
  }

  if (!editable && !reservable) {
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
  const reserveMode = status === "RESERVE" || status === "OBSERVED";
  const observedMode = status === "OBSERVED";
  const picker = (
    <StatusPicker options={[...(editable ? SETTABLE_CORE_STATUSES : []), ...(reservable ? (["RESERVE", "OBSERVED"] as const) : [])]} status={status} onChange={setStatus} named={!reserveMode} error={e.status} />
  );
  if (reserveMode)
    return (
      <ReservationForm
        action={observedMode ? createObservedCoreUsage.bind(null, segmentId) : createCoreReservation.bind(null, segmentId)}
        customers={customers}
        itemsText={observedMode ? `บันทึกว่า core ${cell.number} มีบริษัทใช้งานอยู่` : `จอง core ${cell.number}`}
        submitLabel={observedMode ? "บันทึกการใช้งาน" : "จอง core นี้"}
        observed={observedMode}
        onDone={onDone}
        withFiles
        header={
          <>
            {info}
            {picker}
          </>
        }
      >
        <input type="hidden" name="cores" value={String(cell.number)} />
      </ReservationForm>
    );
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        {info}
        <FormMessage message={state.message} />
        {picker}

        {status === "PEA_INTERNAL" && (
          <Field id="usedBy" label="ผู้ใช้งาน (หน่วยงาน/ผู้รับผิดชอบ)" required error={e.usedBy}>
            <input {...fieldProps("usedBy", e.usedBy)} value={usedBy} onChange={(x) => setUsedBy(x.target.value)} maxLength={200} placeholder="เช่น กฟจ.ตัวอย่าง แผนกสื่อสาร" className={cn(inputCls, "h-11")} />
          </Field>
        )}
        {status && status !== "FREE" && (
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
          “ใช้งาน” ตามสัญญาและ “รอระบุ” มาจากรายการบริการในสัญญา จึงไม่ได้ตั้งจากหน้านี้ — หน่วยงานภายนอกที่ใช้อยู่แล้วแต่ยังไม่มีสัญญา ให้เลือก “บริษัทใช้งาน” (ผูกสัญญาภายหลังได้) การเปลี่ยนสถานะจะแจ้ง กบข./กดส. และบันทึกเหตุผลในประวัติ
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

type PickStatus = CoreStatus | "RESERVE" | "OBSERVED";

/** ตัวเลือก "กำหนดสถานะ" — ใช้ทั้งแผง core เดียวและแผงหลาย core (named=false เมื่อฟอร์มที่ส่งเป็นฟอร์มจอง ไม่ส่ง status) */
function StatusPicker({ options, status, onChange, named, error }: { options: readonly PickStatus[]; status: PickStatus | null; onChange: (s: PickStatus) => void; named: boolean; error?: string }) {
  return (
    <fieldset className="flex flex-col gap-2 border-t border-divider pt-5" aria-describedby={error ? "status-error" : undefined}>
      <legend className="float-left mb-2 w-full text-sm font-medium">กำหนดสถานะ</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((s) => (
          <label
            key={s}
            className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-input bg-surface px-3.5 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring"
          >
            <input type="radio" name={named ? "status" : undefined} value={s} checked={status === s} onChange={() => onChange(s)} className="accent-primary" />
            {s === "RESERVE" ? "จอง" : s === "OBSERVED" ? "บริษัทใช้งาน" : CORE_STATUS_LABEL[s]}
          </label>
        ))}
      </div>
      {error && (
        <p id="status-error" className="text-sm text-danger">
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** กำหนดสถานะ/จอง/บันทึก "บริษัทใช้งาน" หลาย core พร้อมกัน */
function BulkPanel({
  segmentId,
  numbers,
  cells,
  canSetStatus,
  canReserve,
  customers,
  onDone,
}: {
  segmentId: string;
  numbers: number[];
  cells: CoreCell[];
  canSetStatus: boolean;
  canReserve: boolean;
  customers: Customers;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(setCoreStatuses.bind(null, segmentId, numbers), {});
  const allFree = cells.filter((c) => numbers.includes(c.number)).every(isFree);
  const reservable = canReserve && allFree;
  const options: PickStatus[] = [...(canSetStatus ? SETTABLE_CORE_STATUSES : []), ...(reservable ? (["RESERVE", "OBSERVED"] as const) : [])];
  const [status, setStatus] = useState<PickStatus | null>(canSetStatus ? null : "RESERVE");
  const [usedBy, setUsedBy] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const e = state.errors ?? {};
  const reserveMode = status === "RESERVE" || status === "OBSERVED";
  const observedMode = status === "OBSERVED";
  const list = `core ${numbers.join(", ")}`;
  const info = (
    <p className="text-sm tabular-nums">
      เลือกแล้ว <span className="font-semibold text-primary">{numbers.length}</span> core <span className="text-ink-muted">· {list}</span>
    </p>
  );
  const picker = <StatusPicker options={options} status={status} onChange={setStatus} named={!reserveMode} error={e.status} />;

  if (reserveMode)
    return (
      <ReservationForm
        action={observedMode ? createObservedCoreUsage.bind(null, segmentId) : createCoreReservation.bind(null, segmentId)}
        customers={customers}
        itemsText={observedMode ? `บันทึกว่า ${list} มีบริษัทใช้งานอยู่` : `จอง ${list}`}
        submitLabel={observedMode ? "บันทึกการใช้งาน" : `จอง ${numbers.length} core`}
        observed={observedMode}
        onDone={onDone}
        withFiles
        header={
          <>
            {info}
            {picker}
          </>
        }
      >
        <input type="hidden" name="cores" value={numbers.join(",")} />
      </ReservationForm>
    );
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        {info}
        <FormMessage message={state.message} />
        {picker}
        {status === "PEA_INTERNAL" && (
          <Field id="usedBy" label="ผู้ใช้งาน (หน่วยงาน/ผู้รับผิดชอบ)" required error={e.usedBy}>
            <input {...fieldProps("usedBy", e.usedBy)} value={usedBy} onChange={(x) => setUsedBy(x.target.value)} maxLength={200} placeholder="เช่น กฟจ.ตัวอย่าง แผนกสื่อสาร" className={cn(inputCls, "h-11")} />
          </Field>
        )}
        {status && status !== "FREE" && (
          <Field id="statusReason" label="เหตุผล" required error={e.statusReason}>
            <textarea
              {...fieldProps("statusReason", e.statusReason)}
              value={reason}
              onChange={(x) => setReason(x.target.value)}
              rows={3}
              maxLength={500}
              placeholder={REASON_HINT[status as CoreStatus]}
              className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")}
            />
          </Field>
        )}
        <p className="text-sm leading-relaxed text-ink-muted">
          เปลี่ยนสถานะทุก core ที่เลือกพร้อมกัน — ถ้ามี core ใดเปลี่ยนไม่ได้ ระบบจะไม่เปลี่ยนเลยสักแกน        </p>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : `บันทึกสถานะ ${numbers.length} core`}
        </button>
      </div>
    </form>
  );
}

/** ย้ายการจองของ core นี้ไป core ว่างแกนอื่น (เลขผิด/สลับแกน) */
function MoveReserved({ segmentId, from, cells, onDone }: { segmentId: string; from: number; cells: CoreCell[]; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<ReservationState, FormData>(moveReservedCore.bind(null, segmentId, from), {});
  const free = cells.filter(isFree);

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  if (!free.length) return <p className="border-t border-divider pt-5 text-sm text-ink-muted">ไม่มี core ว่างให้ย้ายการจองไป</p>;
  const err = state.errors?.to;
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex flex-col gap-3 border-t border-divider pt-5">
      <FormMessage message={state.message} />
      <Field id="to" label="ย้ายไป core" error={err}>
        <div className="flex gap-2">
          <select {...fieldProps("to", err)} defaultValue="" className={cn(inputCls, "h-11 min-w-0 flex-1 pr-8")}>
            <option value="" disabled>
              เลือก core ว่าง
            </option>
            {free.map((c) => (
              <option key={c.number} value={c.number}>
                core {c.number}
              </option>
            ))}
          </select>
          <button type="submit" disabled={pending} className={buttonVariants({ variant: "outline", size: "lg" })}>
            {pending ? "กำลังย้าย…" : "ย้าย"}
          </button>
        </div>
      </Field>
    </form>
  );
}
