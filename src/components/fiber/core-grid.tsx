"use client";

import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { releaseInternalCore, setCoreStatus, setCoreStatuses, type FormState } from "@/app/(app)/fiber/actions";
import { createCoreReservation, createObservedCoreUsage } from "@/app/(app)/reservations/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { BeDateInput } from "@/components/reservations/be-date-input";
import { CancelReserveButton, CancelUseButton } from "@/components/reservations/cancel-use";
import { ReservationForm } from "@/components/reservations/reservation-form";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { CoreStatus } from "@/generated/prisma/enums";
import type { CoreCounts } from "@/lib/fiber/compute";
import { CORE_STATUS_LABEL, SETTABLE_CORE_STATUSES } from "@/lib/fiber/labels";
import { RESERVABLE_CORE_STATUSES } from "@/lib/reservations/compute";
import type { CoreCell } from "@/lib/fiber/load";
import { formatDateTh, formatDateTimeBE, formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CORE_CELL, CORE_DOT, CoreStatusBadge } from "./core-tone";
import { keepValues, panelBody, panelFooter, SidePanel } from "./side-panel";

/** ช่อง core กว้างอย่างน้อย 44px (touch target) — จำนวนคอลัมน์ปรับตามความกว้าง */
export const coreGridCls = "grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-2";

/** วันที่ ว/ด/ปปปป (พ.ศ.) ตามเวลาไทย */
function bkkDmyBE(d: Date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Bangkok", day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.day}/${p.month}/${Number(p.year) + 543}`;
}
export const coreCellCls = "flex aspect-square min-h-11 w-full items-center justify-center rounded-control border text-sm font-semibold tabular-nums";

type Customers = { id: string; companyName: string }[];

/** core ที่ใบจองถืออยู่โดยยังไม่มีสัญญา (รอยืนยัน = จอง, ยืนยันแล้ว = ใช้งาน) */
const heldOf = (c: CoreCell) => (c.reservation && !c.holder && (c.status === "RESERVED" || c.status === "IN_USE") ? c.reservation : null);
/** core ของใบที่ยังรอ กบข. ยืนยันจอง */
const isPending = (c: CoreCell) => c.status === "RESERVED" && !!c.reservation;

const cellLabel = (c: CoreCell) =>
  `core ${c.number} — ${CORE_STATUS_LABEL[c.status]}${c.holder ? ` · ${c.holder.companyName} (${c.holder.contractNo})` : c.usedBy ? ` · ${c.usedBy}` : ""}${isPending(c) ? " · รอ กบข. ยืนยันจอง" : ""}`;

/** core ที่จอง/บันทึกบริษัทใช้งานได้ — ว่าง/กฟภ.ใช้เอง/ชำรุด ที่ไม่ผูกสัญญาและไม่ถูกใบจองถืออยู่ (ตรงกับกฎฝั่งเซิร์ฟเวอร์) */
const isReservable = (c: CoreCell) => !c.holder && !c.reservation && RESERVABLE_CORE_STATUSES.includes(c.status);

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
  const pickable = (c: CoreCell) => isReservable(c) || (canSetStatus && !c.holder && !heldOf(c));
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
  // ใช้งานอยู่จริง (ยืนยันแล้ว/บริษัทใช้งาน) ใช้คำว่า "ใช้งาน" ไม่ใช่ "จอง"; ยกเลิกต้องมีเหตุผล
  const inUse = !!held && (held.observed || cell.status === "IN_USE");
  const editable = canSetStatus && !cell.holder && !held;
  // จอง = ตัวเลือกหนึ่งของ "กำหนดสถานะ" (เฉพาะ core ว่างที่ไม่ผูกสัญญา)
  const reservable = canReserve && isReservable(cell);

  // ค่าในฟอร์มเป็น state — ส่งไม่ผ่านแล้วค่าที่กรอกยังอยู่; สถานะเดิมที่ตั้งจากหน้านี้ไม่ได้ (จองแบบเก่า) → ยังไม่เลือก
  const [status, setStatus] = useState<CoreStatus | "RESERVE" | "OBSERVED" | null>(editable ? (SETTABLE_CORE_STATUSES.includes(cell.status) ? cell.status : null) : "RESERVE");
  const [usedBy, setUsedBy] = useState(cell.usedBy ?? "");
  const [reason, setReason] = useState(cell.statusReason ?? "");
  // core ที่ตั้งสถานะไว้แล้ว (กฟภ.ใช้เอง/ชำรุด) เปิดมาแสดงรายละเอียดก่อน — กดไอคอนแก้ไขจึงเปลี่ยนสถานะได้
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const lossRow = (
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
  );

  const info = (
    <dl className="flex flex-col gap-4">
      <div>
        <dt className="mb-1.5 text-sm text-ink-muted">สถานะปัจจุบัน</dt>
        <dd>
          {/* core ที่ถือโดยการใช้งานของบริษัท (ไม่มีสัญญา) เรียกว่า "บริษัทใช้งาน" — ไม่ใช่ "ใช้งาน" ที่มาจากสัญญา */}
          <CoreStatusBadge
            status={cell.status}
            label={held && cell.status === "IN_USE" ? "บริษัทใช้งาน" : undefined}
            tone={held && cell.status === "IN_USE" ? "border-primary bg-primary text-white" : undefined}
          />
        </dd>
      </div>
      {held ? (
        <>
          <div>
            <dt className="mb-1 text-sm text-ink-muted">{inUse ? "หน่วยงานที่ใช้งาน" : "หน่วยงานที่จอง"}</dt>
            <dd className="font-medium break-words">{held.orgName}</dd>
          </div>
          <div>
            <dt className="mb-1 text-sm text-ink-muted">{held.observed ? "ผู้บันทึก" : inUse ? "ผู้ขอ" : "ผู้ขอจอง"}</dt>
            <dd className="break-words">{held.requesterName}</dd>
          </div>
          {held.phone && (
            <div>
              <dt className="mb-1 text-sm text-ink-muted">เบอร์ติดต่อ</dt>
              <dd className="tabular-nums">{held.phone}</dd>
            </div>
          )}
          {(held.connectedAt ?? held.usedSince) && (
            <div>
              <dt className="mb-1 text-sm text-ink-muted">{held.connectedAt ? "เชื่อมต่อใช้งานเมื่อ" : "วันที่ใช้งาน"}</dt>
              <dd>{formatDateTh(new Date((held.connectedAt ?? held.usedSince)!))}</dd>
            </div>
          )}
          <div>
            <dt className="mb-1 text-sm text-ink-muted">{held.observed ? "รายละเอียดที่พบ" : inUse ? "เหตุผลที่ขอใช้" : "เหตุผลการจอง"}</dt>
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
      {lossRow}
      {held?.confirmedAt && (
        <div className="text-sm text-ink-muted">
          {held.confirmedBy ?? "-"} · {bkkDmyBE(held.confirmedAt)}
        </div>
      )}
    </dl>
  );

  // ตั้งสถานะเมื่อไหร่ โดยใคร (จาก audit log) — แสดงใต้รายละเอียดของ core ที่ตั้งสถานะไว้
  const record =
    cell.statusAt || cell.statusBy ? (
      <p className="text-sm text-ink-muted">
        บันทึกเมื่อ {cell.statusAt ? formatDateTimeBE(cell.statusAt) : "-"} · โดย {cell.statusBy ?? "-"}
      </p>
    ) : null;

  if (held) {
    const manage = canReserve && cell.id;
    return (
      <>
        <div className={panelBody}>
          <p className="rounded-control bg-brand-purple-soft px-4 py-3 text-sm leading-relaxed text-ink-muted">
            {waiting
              ? "รอ กบข. ยืนยันจอง — ยืนยันหรือไม่รับได้จากปุ่ม “รอดำเนินการ”"
              : held.observed
                ? "บริษัทนี้ใช้ core นี้อยู่แล้ว — รอ กบท. ผูกสัญญา"
                : "กบข./กดส. ยืนยันแล้ว — core นี้ใช้งานอยู่ รอ กบท. ผูกสัญญา"}
          </p>
          {info}
        </div>
        <div className={panelFooter}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
          {manage && inUse && <CancelUseButton reservationId={held.id} itemId={manage} itemLabel={`core ${cell.number}`} orgName={held.orgName} onDone={onDone} />}
          {/* ยกเลิกแล้วคืนเป็นว่างทันที — onDone ปิดแผง ไม่ต้องให้กำหนดสถานะต่อ */}
          {manage && !inUse && <CancelReserveButton reservationId={held.id} itemId={manage} itemLabel={`core ${cell.number}`} orgName={held.orgName} onDone={onDone} />}
        </div>
      </>
    );
  }

  if (!editable && !reservable) {
    return (
      <>
        <div className={panelBody}>
          {info}
          {record}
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

  if (editable && !editing && (cell.status === "PEA_INTERNAL" || cell.status === "FAULTY")) {
    return (
      <>
        <div className={panelBody}>
          {cell.status === "PEA_INTERNAL" ? (
            <>
              <p className="rounded-control bg-brand-purple-soft px-4 py-3 text-sm leading-relaxed text-ink-muted">กฟภ. ใช้งาน core นี้ — ยกเลิกการใช้งานก่อนจึงจะเปลี่ยนสถานะได้</p>
              {/* โครงเดียวกับแผงบริษัทใช้งาน: สถานะ → หน่วยงาน → ผู้บันทึก → เหตุผล → Loss → ผู้บันทึก · วันที่ ท้ายแผง */}
              <dl className="flex flex-col gap-4">
                <div>
                  <dt className="mb-1.5 text-sm text-ink-muted">สถานะปัจจุบัน</dt>
                  <dd>
                    <CoreStatusBadge status={cell.status} tone="border-success bg-success text-white" />
                  </dd>
                </div>
                <div>
                  <dt className="mb-1 text-sm text-ink-muted">หน่วยงานที่ใช้งาน</dt>
                  <dd className="font-medium break-words">{cell.usedBy ?? "-"}</dd>
                </div>
                <div>
                  <dt className="mb-1 text-sm text-ink-muted">วันที่ใช้งาน</dt>
                  <dd>{cell.usedSince ? formatDateTh(cell.usedSince) : "-"}</dd>
                </div>
                <div>
                  <dt className="mb-1 text-sm text-ink-muted">ผู้บันทึก</dt>
                  <dd className="break-words">{cell.statusBy ?? "-"}</dd>
                </div>
                <div>
                  <dt className="mb-1 text-sm text-ink-muted">เหตุผล</dt>
                  <dd className="break-words whitespace-pre-line">{cell.statusReason ?? "-"}</dd>
                </div>
                {lossRow}
                {cell.statusAt && (
                  <div className="text-sm text-ink-muted">
                    {cell.statusBy ?? "-"} · {bkkDmyBE(cell.statusAt)}
                  </div>
                )}
              </dl>
            </>
          ) : (
            <>
              {info}
              {record}
            </>
          )}
        </div>
        <div className={panelFooter}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
          {/* กฟภ. ใช้งาน: ยกเลิกการใช้งานเหมือนใบบริษัทใช้งาน; ชำรุด: แก้ไขสถานะ */}
          {cell.status === "PEA_INTERNAL" ? (
            <CancelInternalButton segmentId={segmentId} coreNumber={cell.number} onDone={onDone} />
          ) : (
            <button type="button" onClick={() => setEditing(true)} className={buttonVariants({ variant: "outline", size: "lg" })}>
              แก้ไขสถานะ
            </button>
          )}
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
          <Field id="usedBy" label="ผู้ใช้งาน" required error={e.usedBy}>
            <input {...fieldProps("usedBy", e.usedBy)} value={usedBy} onChange={(x) => setUsedBy(x.target.value)} maxLength={200} placeholder="เช่น กฟจ.ตัวอย่าง แผนกสื่อสาร" className={cn(inputCls, "h-11")} />
          </Field>
        )}
        {status === "PEA_INTERNAL" && (
          <Field id="usedSince" label="วันที่ใช้งาน" required hint="ว/ด/ปปปป (พ.ศ.) — วันที่ กฟภ. เริ่มใช้งาน" error={e.usedSince}>
            <BeDateInput id="usedSince" name="usedSince" />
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

/** ยกเลิกการใช้งาน core ที่ กฟภ. ใช้งาน/ชำรุด → ว่าง; ต้องระบุเหตุผล (เข้า audit log) */
function CancelInternalButton({ segmentId, coreNumber, onDone }: { segmentId: string; coreNumber: number; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(buttonVariants({ variant: "outline", size: "lg" }), "text-danger hover:text-danger")}>
        ยกเลิกการใช้งาน
      </button>
      <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={`core ${coreNumber}`} title="ยกเลิกการใช้งาน">
        {open && <CancelInternalForm segmentId={segmentId} coreNumber={coreNumber} onDone={onDone} />}
      </SidePanel>
    </>
  );
}

function CancelInternalForm({ segmentId, coreNumber, onDone }: { segmentId: string; coreNumber: number; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(releaseInternalCore.bind(null, segmentId, coreNumber), {});
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <p className="text-sm leading-relaxed text-ink-muted">core {coreNumber} จะกลับเป็นว่าง — เหตุผลบันทึกไว้ในประวัติ (audit log)</p>
        <Field id="note" label="เหตุผลที่ยกเลิกการใช้งาน" required error={e.note}>
          <textarea {...fieldProps("note", e.note)} rows={3} maxLength={500} placeholder="เช่น เลิกใช้สื่อสาร / บันทึกผิด" className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ไม่ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={cn(buttonVariants({ size: "lg" }), "bg-danger text-white hover:bg-danger/85")}>
          {pending ? "กำลังยกเลิก…" : "ยืนยันยกเลิกการใช้งาน"}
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
  const allFree = cells.filter((c) => numbers.includes(c.number)).every(isReservable);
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
          <Field id="usedBy" label="ผู้ใช้งาน" required error={e.usedBy}>
            <input {...fieldProps("usedBy", e.usedBy)} value={usedBy} onChange={(x) => setUsedBy(x.target.value)} maxLength={200} placeholder="เช่น กฟจ.ตัวอย่าง แผนกสื่อสาร" className={cn(inputCls, "h-11")} />
          </Field>
        )}
        {status === "PEA_INTERNAL" && (
          <Field id="usedSince" label="วันที่ใช้งาน" required hint="ว/ด/ปปปป (พ.ศ.) — วันที่ กฟภ. เริ่มใช้งาน" error={e.usedSince}>
            <BeDateInput id="usedSince" name="usedSince" />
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
