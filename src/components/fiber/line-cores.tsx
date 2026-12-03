"use client";

import { Clock3 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { assignLineCores, type FormState } from "@/app/(app)/fiber/actions";
import { FormMessage } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { CORE_STATUS_LABEL } from "@/lib/fiber/labels";
import { isOwnHold } from "@/lib/fiber/match";
import type { CoreCell, LineCores } from "@/lib/fiber/load";
import { cn } from "@/lib/utils";
import { coreCellCls, coreGridCls } from "./core-grid";
import { CORE_CELL } from "./core-tone";
import { panelBody, panelFooter, SidePanel } from "./side-panel";

/**
 * กล่อง "รอระบุ" — core ที่สัญญาขอแล้วแต่ยังไม่ระบุเลข แสดงแยกจาก "ว่าง" พร้อมชื่อบริษัทและจำนวน core (REQUIREMENTS §3)
 * กบท. และ กบข./กดส. ระบุ/แก้เลข core จริงของแต่ละรายการได้จากที่นี่ (REQUIREMENTS §2)
 */
export function LineCoresPanel({ segmentId, lines, cells, canAssign }: { segmentId: string; lines: LineCores[]; cells: CoreCell[]; canAssign: boolean }) {
  // ?assign=<รายการบริการ>&cores=10,11 (จากคำแนะนำในใบจอง) → เปิดแผงระบุเลข core พร้อมเลือก core ที่จองไว้ให้
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const wantId = params.get("assign");
  const wantCores = (params.get("cores") ?? "").split(",").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  const [openId, setOpenId] = useState<string | null>(wantId);
  const [prevWant, setPrevWant] = useState(wantId);
  if (wantId !== prevWant) {
    setPrevWant(wantId);
    if (wantId) setOpenId(wantId);
  }
  const close = () => {
    setOpenId(null);
    if (wantId) router.replace(pathname, { scroll: false });
  };
  const selected = lines.find((l) => l.lineItemId === openId) ?? null;
  const waiting = lines.filter((l) => l.pending > 0);
  const assigned = lines.filter((l) => l.pending === 0);
  const totalPending = waiting.reduce((a, l) => a + l.pending, 0);
  if (!waiting.length && !(canAssign && assigned.length)) return null;

  const assignBtn = (l: LineCores, label: string) => (
    <button type="button" onClick={() => setOpenId(l.lineItemId)} className={cn(buttonVariants({ variant: "outline" }), "shrink-0")} aria-label={`${label} — ${l.companyName} (${l.contractNo})`}>
      {label}
    </button>
  );

  return (
    <>
      {waiting.length > 0 && (
        <section aria-labelledby="pending-title" className="rounded-xl border border-brand-gold/50 bg-brand-gold/10 px-4 py-3.5">
          <h3 id="pending-title" className="flex items-center gap-2 font-semibold">
            <Clock3 className="size-4 shrink-0 text-brand-gold" aria-hidden="true" />
            รอระบุ {totalPending} core
          </h3>
          <p className="mt-0.5 text-sm text-ink-muted">สัญญาขอใช้แล้วแต่ยังไม่ระบุเลข core — ไม่นับรวมกับ “ว่าง”</p>
          <ul className="mt-3 divide-y divide-brand-gold/25">
            {waiting.map((l) => (
              <li key={l.lineItemId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-medium break-words">{l.companyName}</p>
                  <p className="text-sm text-ink-muted">
                    <Link href={`/contracts/${l.contractId}`} className="rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                      {l.contractNo}
                    </Link>
                    {l.numbers.length > 0 && <span className="tabular-nums"> · ระบุแล้ว core {l.numbers.join(", ")}</span>}
                  </p>
                </div>
                <p className="text-sm whitespace-nowrap tabular-nums">
                  <span className="text-lg font-semibold text-primary">{l.pending}</span> <span className="text-ink-muted">core</span>
                </p>
                {canAssign && assignBtn(l, "ระบุเลข core")}
              </li>
            ))}
          </ul>
        </section>
      )}

      {canAssign && assigned.length > 0 && (
        <section aria-labelledby="assigned-title" className="rounded-xl border border-border px-4 py-3.5">
          <h3 id="assigned-title" className="font-semibold">
            ระบุเลข core แล้ว
          </h3>
          <ul className="mt-1 divide-y divide-divider">
            {assigned.map((l) => (
              <li key={l.lineItemId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-medium break-words">{l.companyName}</p>
                  <p className="text-sm text-ink-muted tabular-nums">
                    {l.contractNo} · core {l.numbers.join(", ")}
                  </p>
                </div>
                {assignBtn(l, "แก้เลข core")}
              </li>
            ))}
          </ul>
        </section>
      )}

      {canAssign && (
        <SidePanel open={selected !== null} onClose={close} eyebrow={selected ? `${selected.companyName} · ${selected.contractNo}` : undefined} title="ระบุเลข core">
          {selected && <AssignForm key={selected.lineItemId} segmentId={segmentId} line={selected} cells={cells} initialPick={selected.lineItemId === wantId ? wantCores : undefined} onDone={close} />}
        </SidePanel>
      )}
    </>
  );
}

/** core ที่จองไว้และผูกสัญญาได้: "จอง" แบบเดิม (ไม่มีการจอง) หรือใบภายนอกที่ กบข. ยืนยันแล้ว (ใช้งาน ไม่มีสัญญา) — ตรงกับ isClaimableCore ฝั่ง server */
const claimableHeld = (c: CoreCell) => !c.holder && ((c.status === "RESERVED" && !c.reservation) || (c.status === "IN_USE" && !!c.reservation));

/** ฟอร์มเลือกเลข core ของรายการ 1 รายการ — ใช้ทั้งในหน้าเส้นทางและแผงในหน้าสัญญา */
export function AssignForm({
  segmentId,
  line,
  cells,
  initialPick,
  onDone,
}: {
  segmentId: string;
  line: LineCores;
  cells: CoreCell[];
  /** core ที่จองไว้ซึ่งเลือกให้ก่อน (เพิ่มจากเลขเดิม ไม่เกินจำนวนที่สัญญาใช้) */
  initialPick?: number[];
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(assignLineCores.bind(null, segmentId, line.lineItemId), {});
  const quota = line.numbers.length + line.pending;
  const [picked, setPicked] = useState<number[]>(() => {
    const extra = (initialPick ?? []).filter((n) => !line.numbers.includes(n) && cells.some((c) => c.number === n && claimableHeld(c)));
    return [...line.numbers, ...extra].slice(0, quota).sort((a, b) => a - b);
  });
  const full = picked.length >= quota;
  const ownCount = cells.filter((c) => claimableHeld(c) && isOwnHold(c, line.companyName)).length;
  // จองให้หน่วยงานอื่นแต่ผูกกับรายการนี้ — เตือนอย่างเดียว ไม่ห้าม (เช่น ชื่อสะกดต่างกัน)
  const otherOrgs = [
    ...new Set(cells.flatMap((c) => (claimableHeld(c) && c.reservation && c.reservation.orgName !== line.companyName && picked.includes(c.number) ? [c.reservation.orgName] : []))),
  ];

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  // ตรวจจำนวนใน updater ด้วย — กดเร็วติดกันก่อน re-render ก็เลือกเกินจำนวนที่สัญญาใช้ไม่ได้
  const toggle = (n: number) => setPicked((p) => (p.includes(n) ? p.filter((x) => x !== n) : p.length >= quota ? p : [...p, n].sort((a, b) => a - b)));

  return (
    <form action={formAction} className="flex min-h-0 flex-1 flex-col">
      <input type="hidden" name="cores" value={picked.join(",")} />
      <div className={panelBody}>
        <FormMessage message={state.message ?? state.errors?.cores} />
        <p className="text-sm leading-relaxed text-ink-muted">
          สัญญาใช้ <span className="font-semibold text-ink">{quota} core</span> ในเส้นทางนี้ — เลือกเลข core ที่ใช้งานจริง (เลือกได้เฉพาะ core ว่าง core ที่ กบข. ยืนยันการจองแล้ว และ core เดิมของรายการนี้ — core ที่รอยืนยันเลือกไม่ได้) ที่ยังไม่เลือกคงเป็น “รอระบุ”
        </p>
        <ul className={coreGridCls} aria-label="เลือกเลข core">
          {cells.map((c) => {
            const own = c.holder?.lineItemId === line.lineItemId;
            const on = picked.includes(c.number);
            // core ที่จองไว้ซึ่งผูกได้ (จองแบบเดิม / ใบที่ยืนยันแล้ว) — การจองเป็น "ผูกแล้ว"; รอยืนยันเลือกไม่ได้
            const held = claimableHeld(c);
            const waiting = c.status === "RESERVED" && !!c.reservation;
            const selectable = own || held || (c.status === "FREE" && !c.holder);
            const disabled = !selectable || (!on && full);
            const ownHold = held && isOwnHold(c, line.companyName);
            const label = held
              ? `core ${c.number} — จอง${c.reservation ? `: ${c.reservation.orgName}` : ""}${ownHold ? " — ของคู่สัญญานี้" : ""}`
              : waiting
                ? `core ${c.number} — รอเชื่อมต่อใช้งาน เลือกไม่ได้`
                : `core ${c.number}${selectable ? "" : ` — ${CORE_STATUS_LABEL[c.status]} เลือกไม่ได้`}`;
            return (
              <li key={c.number}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={disabled}
                  onClick={() => toggle(c.number)}
                  aria-label={label}
                  title={held ? label : undefined}
                  className={cn(
                    coreCellCls,
                    "relative outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                    on ? CORE_CELL.IN_USE : selectable ? cn(held ? CORE_CELL.RESERVED : CORE_CELL.FREE, !full && "hover:border-brand-purple") : cn(CORE_CELL[c.status], "opacity-45"),
                    disabled && selectable && "opacity-45",
                    disabled && "cursor-not-allowed",
                  )}
                >
                  {c.number}
                  {ownHold && <span aria-hidden="true" className="absolute top-1 right-1 size-2 rounded-full bg-brand-gold" />}
                </button>
              </li>
            );
          })}
        </ul>
        {ownCount > 0 && (
          <p className="flex items-center gap-2 text-sm text-ink-muted">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand-gold" />
            core ที่จอง/ใช้อยู่ของ {line.companyName}
          </p>
        )}
        <p className="text-sm tabular-nums" aria-live="polite">
          เลือกแล้ว <span className="font-semibold text-primary">{picked.length}</span> / {quota} core
          {picked.length > 0 && <span className="text-ink-muted"> · core {picked.join(", ")}</span>}
          {picked.length < quota && <span className="text-ink-muted"> · รอระบุอีก {quota - picked.length}</span>}
        </p>
        {otherOrgs.length > 0 && (
          <p role="status" className="rounded-control border border-brand-gold/50 bg-brand-gold/10 px-4 py-3 text-sm leading-relaxed">
            core ที่เลือกจองไว้ให้ <span className="font-semibold">{otherOrgs.join(", ")}</span> ไม่ใช่ {line.companyName} — ตรวจสอบให้แน่ใจก่อนบันทึก (ผูกได้)
          </p>
        )}
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึกเลข core"}
        </button>
      </div>
    </form>
  );
}
