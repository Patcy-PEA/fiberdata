"use client";

import { Zap } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { clearPort, movePort, setPort, type FormState } from "@/app/(app)/bandwidth/actions";
import { createObservedPortUsage, createPortReservation } from "@/app/(app)/reservations/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { CancelReserveButton, CancelUseButton } from "@/components/reservations/cancel-use";
import { ReservationForm } from "@/components/reservations/reservation-form";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { AssetOwnerType, BandwidthDeviceKind, BandwidthServiceType } from "@/generated/prisma/enums";
import type { PortCounts, PortOptions, PortRow } from "@/lib/bandwidth/load";
import { PORT_STATE_LABEL, portState } from "@/lib/bandwidth/port-state";
import { PORT_OWNER_LABEL, portHint, SERVICE_TYPE_LABEL, SERVICE_TYPES, type PortHint } from "@/lib/bandwidth/standard";
import { formatDateTimeBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PORT_CELL, PORT_DOT } from "./port-tone";

type Device = { id: string; kind: BandwidthDeviceKind; standard: boolean; atOffice: boolean; portCount: number };
type Cell = { no: number; port: PortRow | null; hint: PortHint | null };
type Customers = { id: string; companyName: string }[];

const OWNERS: AssetOwnerType[] = ["CUSTOMER", "PEA", "OTHER"];
const choice =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-input bg-surface px-3 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";

const portName = (c: Cell) => `port ${c.no}${c.hint?.alt ? ` (${c.hint.alt})` : ""}`;
const ownerText = (p: PortRow) =>
  p.status !== "IN_USE" ? PORT_STATE_LABEL[portState(p)] : p.ownerType === "CUSTOMER" ? (p.ownerCustomer?.companyName ?? "คู่สัญญา") : (p.ownerName ?? PORT_OWNER_LABEL[p.ownerType ?? "OTHER"]);
const routeText = (o: string, d: string | null) => (d ? `${o} → ${d}` : `${o} (จุดเดียว)`);
const serviceText = (p: PortRow) => (p.serviceType ? (p.serviceType === "OTHER" ? (p.serviceTypeOther ?? "อื่น ๆ") : SERVICE_TYPE_LABEL[p.serviceType]) : null);

/** การจองที่ port ยังถือไว้อยู่ (จองแล้วยังไม่ผูกสัญญา) */
const heldOf = (p: PortRow | null) => (p?.reservation && !p.contract ? p.reservation : null);
/** port ของใบที่ยังรอเชื่อมต่อใช้งาน (สี "จอง"); ใบที่ยืนยันแล้วแสดงสีตามผู้ใช้งาน */
const pendingOf = (p: PortRow | null) => {
  const h = heldOf(p);
  return h && !h.confirmedAt ? h : null;
};

const cellLabel = (c: Cell) => {
  const held = heldOf(c.port);
  if (held) return held.confirmedAt ? `${portName(c)} — ยืนยันแล้ว: ${held.orgName} (รอผูกสัญญา)` : `${portName(c)} — จอง: ${held.orgName} (รอเชื่อมต่อใช้งาน)`;
  const p = c.port;
  // ชำรุด/จอง (ตั้งจากแผง port) ไม่มีผู้ใช้ — แสดงสถานะ + เหตุผล
  if (p && p.status !== "IN_USE") return `${portName(c)} — ${ownerText(p)}${p.note ? `: ${p.note}` : ""}`;
  return `${portName(c)} — ${p ? `${PORT_OWNER_LABEL[p.ownerType ?? "OTHER"]}: ${ownerText(p)}${p.contract ? ` (${p.contract.contractNo})` : ""}` : `ว่าง${c.hint ? ` · แนะนำ ${c.hint.label}` : ""}`}`;
};

const focusRing = "outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2";

/**
 * port ทุกช่องของอุปกรณ์ ลงสีตามผู้ใช้งาน — กดเพื่อดู/กำหนดว่าใครใช้ (port ว่างแสดงชื่อแนะนำตามมาตรฐาน กฟภ. เป็นตัวอักษรจาง)
 * canReserve (กบท./กบข./กดส.): โหมด "เลือกจองหลาย port" เลือก port ว่างหลายช่องแล้วจองครั้งเดียว (spec §5)
 */
export function PortGrid({
  device,
  ports,
  counts,
  options,
  canReserve,
  customers,
}: {
  device: Device;
  ports: PortRow[];
  counts: PortCounts;
  options: PortOptions | null;
  canReserve: boolean;
  customers: Customers;
}) {
  const [openNo, setOpenNo] = useState<number | null>(null);
  const byNo = new Map(ports.map((p) => [p.portNo, p]));
  const cells: Cell[] = Array.from({ length: device.portCount }, (_, i) => ({ no: i + 1, port: byNo.get(i + 1) ?? null, hint: portHint(device, i + 1) }));
  const selected = cells.find((c) => c.no === openNo) ?? null;
  const [picking, setPicking] = useState(false);
  const [rawPicks, setPicks] = useState<number[]>([]);
  // port ที่เลือกแล้วแต่ไม่ว่างอีกหลัง refresh (คนอื่นจอง/กำหนดไปก่อน) ไม่นับและไม่ส่ง
  const picks = rawPicks.filter((n) => !byNo.has(n) && n <= device.portCount);
  const [reserving, setReserving] = useState(false);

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
  const legend = [
    ["CUSTOMER", "คู่สัญญา", counts.customer],
    ["PEA", "ระบบงาน กฟภ.", counts.pea],
    ["OTHER", "อื่น ๆ", counts.other],
    ["RESERVED", "จอง", counts.reserved],
    ["FAULTY", "ชำรุด", counts.faulty],
    ["FREE", "ว่าง", counts.free],
  ] as const;

  return (
    <>
      {canReserve && (
        <div className="mb-3 flex justify-end">
          <button type="button" aria-pressed={picking} onClick={togglePicking} className={cn(buttonVariants({ variant: "outline", size: "lg" }), picking && "border-brand-purple bg-brand-purple-soft text-primary")}>
            {picking ? "เลิกเลือก" : "เลือกจองหลาย port"}
          </button>
        </div>
      )}

      <ul className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-2" aria-label={picking ? "เลือก port ว่างที่จะจอง" : `port ทั้ง ${device.portCount} port`}>
        {cells.map((c) => {
          const held = !!heldOf(c.port);
          const waiting = !!pendingOf(c.port);
          const free = !c.port;
          const on = picking && picks.includes(c.no);
          // ใบที่รอเชื่อมต่อใช้งาน = สี "จอง"; ใบที่ยืนยันแล้วแสดงตามผู้ใช้งาน; ชำรุด/จอง (ตั้งจากแผง port) ตาม status
          const state = waiting ? "RESERVED" : portState(c.port && { status: c.port.status, ownerType: c.port.ownerType });
          const tone = on ? cn(PORT_CELL.RESERVED, "ring-2 ring-brand-purple") : PORT_CELL[state];
          const dark = state !== "FREE" && state !== "OTHER" && state !== "RESERVED";
          return (
            <li key={c.no}>
              <button
                type="button"
                onClick={() => (picking ? togglePick(c.no) : setOpenNo(c.no))}
                aria-pressed={picking && free ? on : undefined}
                disabled={picking && !free}
                aria-label={picking ? (free ? portName(c) : `${cellLabel(c)} — จองไม่ได้`) : cellLabel(c)}
                className={cn(
                  "flex h-full min-h-[76px] w-full flex-col gap-0.5 rounded-control border px-3 py-2 text-left text-sm transition-shadow",
                  focusRing,
                  tone,
                  !picking && "hover:shadow-card-hover",
                  picking && free && !on && "hover:border-brand-purple",
                  picking && !free && "cursor-not-allowed opacity-45",
                )}
              >
                <span className="flex items-center gap-1.5 font-semibold tabular-nums">
                  P{c.no}
                  {c.hint?.alt && <span className={cn("font-normal", dark ? "text-white/75" : "text-ink-muted")}>({c.hint.alt})</span>}
                  {c.hint?.surge && <Zap className="ml-auto size-3.5 shrink-0" aria-hidden="true" />}
                </span>
                {c.port ? (
                  <>
                    <span className="line-clamp-2 font-medium break-words">{held ? c.port.reservation!.orgName : ownerText(c.port)}</span>
                    {held ? (
                      <span className={cn("truncate text-xs", dark ? "text-white/80" : "text-ink-muted")}>{waiting ? "จอง · รอเชื่อมต่อใช้งาน" : "ยืนยันแล้ว · รอผูกสัญญา"}</span>
                    ) : (c.port.contract || serviceText(c.port) || (!c.port.route && c.port.lineOrigin)) && (
                      <span className={cn("truncate text-xs", dark ? "text-white/80" : "text-ink-muted")}>{[c.port.contract?.contractNo, serviceText(c.port), !c.port.route && c.port.lineOrigin ? "ยังไม่ผูกเส้นทาง" : null].filter(Boolean).join(" · ")}</span>
                    )}
                  </>
                ) : (
                  <span className="line-clamp-2 text-xs break-words text-ink-subtle">{c.hint ? c.hint.label : "ว่าง"}</span>
                )}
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
                เลือกแล้ว <span className="font-semibold text-primary">{picks.length}</span> port <span className="text-ink-muted">· port {picks.join(", ")}</span>
              </>
            ) : (
              <span className="text-ink-muted">กดเลือก port ว่างที่จะจอง</span>
            )}
          </p>
          <button type="button" disabled={!picks.length} onClick={() => setReserving(true)} className={buttonVariants({ size: "lg" })}>
            จอง {picks.length} port
          </button>
        </div>
      )}

      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-ink-muted">
        {legend.map(([k, label, n]) => (
          <li key={k} className="flex items-center gap-2">
            <span aria-hidden="true" className={cn("size-3 rounded-[4px]", PORT_DOT[k])} />
            {label} <span className="font-semibold text-ink tabular-nums">{n}</span>
          </li>
        ))}
        {device.standard && (
          <li className="flex items-center gap-1.5">
            <Zap className="size-3.5" aria-hidden="true" /> with Surge Protection · ตัวอักษรจาง = ชื่อการใช้งานแนะนำตามมาตรฐาน กฟภ.
          </li>
        )}
      </ul>

      <SidePanel open={selected !== null} onClose={() => setOpenNo(null)} eyebrow={selected?.hint ? `แนะนำ: ${selected.hint.label}` : "การใช้งาน port"} title={selected ? portName(selected) : "port"}>
        {selected && (
          // key รวมสถานะการจอง — ปล่อย/ผูกแล้วแผงเริ่มใหม่ตามสถานะใหม่
          <PortPanel
            key={`${selected.no}:${heldOf(selected.port)?.id ?? ""}`}
            device={device}
            cell={selected}
            options={options}
            canReserve={canReserve}
            freePorts={cells.filter((c) => !c.port).map((c) => c.no)}
            customers={customers}
            onDone={() => setOpenNo(null)}
          />
        )}
      </SidePanel>

      {canReserve && (
        <SidePanel open={reserving} onClose={() => setReserving(false)} eyebrow={`port ${picks.join(", ")}`} title="จอง port">
          {reserving && (
            <ReservationForm action={createPortReservation.bind(null, device.id)} customers={customers} itemsText={`จอง port ${picks.join(", ")}`} submitLabel={`จอง ${picks.length} port`} onDone={reserved} withFiles>
              <input type="hidden" name="ports" value={picks.join(",")} />
            </ReservationForm>
          )}
        </SidePanel>
      )}
    </>
  );
}

function PortInfo({ p }: { p: PortRow }) {
  const held = heldOf(p);
  // ใช้งานอยู่จริง (ยืนยันแล้ว/บริษัทใช้งาน) ใช้คำว่า "ใช้งาน" ไม่ใช่ "จอง"
  const inUse = !!held && (held.observed || !!held.confirmedAt);
  if (held)
    return (
      <dl className="flex flex-col gap-4">
        <div>
          <dt className="mb-1 text-sm text-ink-muted">สถานะ</dt>
          <dd className="font-medium">{held.observed ? "บริษัทใช้งานอยู่ — รอผูกสัญญา" : held.confirmedAt ? "กบข./กดส. ยืนยันแล้ว — ใช้งาน รอผูกสัญญา" : "จอง — รอเชื่อมต่อใช้งาน"}</dd>
        </div>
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
        <div>
          <dt className="mb-1 text-sm text-ink-muted">{held.observed ? "รายละเอียดที่พบ" : inUse ? "เหตุผลที่ขอใช้" : "เหตุผลการจอง"}</dt>
          <dd className="break-words whitespace-pre-line">{held.reason}</dd>
        </div>
        <p className="text-sm text-ink-subtle">
          แก้ไขล่าสุด {formatDateTimeBE(p.updatedAt)} · {p.updatedBy}
        </p>
      </dl>
    );
  return (
    <dl className="flex flex-col gap-4">
      <div>
        <dt className="mb-1 text-sm text-ink-muted">{p.status === "IN_USE" ? `ผู้ใช้งาน · ${PORT_OWNER_LABEL[p.ownerType ?? "OTHER"]}` : "สถานะ"}</dt>
        <dd className="font-medium break-words">{ownerText(p)}</dd>
        {p.contract && (
          <dd>
            <Link href={`/contracts/${p.contract.id}`} className="mt-0.5 block w-fit rounded-sm text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              สัญญา {p.contract.contractNo}
            </Link>
          </dd>
        )}
      </div>
      {p.route ? (
        <div>
          <dt className="mb-1 text-sm text-ink-muted">เส้นทาง</dt>
          <dd>
            <Link href={`/bandwidth/routes/${p.route.id}`} className="rounded-sm font-medium break-words text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              {routeText(p.route.origin, p.route.destination)}
            </Link>
          </dd>
        </div>
      ) : (
        p.lineOrigin && (
          <div>
            <dt className="mb-1 text-sm text-ink-muted">เส้นทาง (ข้อมูลเดิมในสัญญา)</dt>
            <dd className="break-words">{routeText(p.lineOrigin, p.lineDestination)}</dd>
            <dd className="mt-1 rounded-control bg-brand-gold/15 px-3 py-2 text-sm text-ink">ยังไม่ผูกเส้นทาง — เลือกเส้นทางในฟอร์มด้านล่างเพื่อผูกกับทะเบียนเส้นทาง</dd>
          </div>
        )
      )}
      {serviceText(p) && (
        <div>
          <dt className="mb-1 text-sm text-ink-muted">Service type</dt>
          <dd>{serviceText(p)}</dd>
        </div>
      )}
      {p.note && (
        <div>
          <dt className="mb-1 text-sm text-ink-muted">หมายเหตุ</dt>
          <dd className="break-words whitespace-pre-line">{p.note}</dd>
        </div>
      )}
      <p className="text-sm text-ink-subtle">
        แก้ไขล่าสุด {formatDateTimeBE(p.updatedAt)} · {p.updatedBy}
      </p>
    </dl>
  );
}

function PortPanel({
  device,
  cell,
  options,
  canReserve,
  freePorts,
  customers,
  onDone,
}: {
  device: Device;
  cell: Cell;
  options: PortOptions | null;
  canReserve: boolean;
  freePorts: number[];
  customers: Customers;
  onDone: () => void;
}) {
  const p = cell.port;
  const held = heldOf(p);
  // port ว่าง: กำหนดผู้ใช้งาน (ค่าเริ่มต้น) หรือ จอง — เหมือนตัวเลือก "จอง" ในแผง core
  const [mode, setMode] = useState<"use" | "reserve" | "observed">("use");
  const freeChoice = !p && canReserve ? <FreeModeChoice value={mode} onChange={setMode} /> : null;
  // port ที่ใบจองถืออยู่ — ไม่ใช้ฟอร์มกำหนดผู้ใช้งาน; ย้ายเลข (เฉพาะรอยืนยัน)/ยกเลิกจองจากที่นี่ ผูกสัญญาทำที่หน้าเส้นทาง
  if (p && held) {
    return (
      <>
        <div className={panelBody}>
          <PortInfo p={p} />
          {canReserve && !held.confirmedAt && (
            <div className="border-t border-divider pt-5">
              <MovePort deviceId={device.id} from={cell.no} freePorts={freePorts} onDone={onDone} />
            </div>
          )}
        </div>
        <div className={panelFooter}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
          {canReserve && (held.observed || held.confirmedAt) && <CancelUseButton reservationId={held.id} itemId={p.id} itemLabel={`port ${cell.no}`} orgName={held.orgName} onDone={onDone} />}
          {canReserve && !held.observed && !held.confirmedAt && <CancelReserveButton reservationId={held.id} itemId={p.id} itemLabel={`port ${cell.no}`} orgName={held.orgName} onDone={onDone} />}
        </div>
      </>
    );
  }
  if (!p && canReserve && mode !== "use") {
    const seen = mode === "observed";
    return (
      <ReservationForm
        action={seen ? createObservedPortUsage.bind(null, device.id) : createPortReservation.bind(null, device.id)}
        customers={customers}
        itemsText={seen ? `บันทึกว่า port ${cell.no} มีบริษัทใช้งานอยู่` : `จอง port ${cell.no}`}
        submitLabel={seen ? "บันทึกการใช้งาน" : "จอง port นี้"}
        onDone={onDone}
        header={freeChoice}
        observed={seen}
        withFiles
      >
        <input type="hidden" name="ports" value={String(cell.no)} />
      </ReservationForm>
    );
  }
  if (!options) {
    return (
      <>
        <div className={panelBody}>{p ? <PortInfo p={p} /> : <p className="text-ink-muted">port นี้ว่าง{cell.hint ? ` — ชื่อการใช้งานแนะนำ: ${cell.hint.label}` : ""}</p>}</div>
        <div className={panelFooter}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
        </div>
      </>
    );
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto [&>*]:shrink-0">
      {freeChoice && <div className="px-6 pt-5">{freeChoice}</div>}
      {p && (
        <div className="flex flex-col gap-4 border-b border-divider px-6 py-5">
          <PortInfo p={p} />
          <div className="flex flex-wrap items-start gap-2">
            <MovePort deviceId={device.id} from={cell.no} freePorts={freePorts} onDone={onDone} />
            <ConfirmDelete
              action={async () => {
                const r = await clearPort(device.id, cell.no);
                if (r.ok) onDone();
                return r;
              }}
              title={`ล้างการใช้งาน port ${cell.no}?`}
              description="port จะกลับเป็นว่าง — ประวัติการแก้ไขยังอยู่ใน audit log"
              trigger="ล้างการใช้งาน"
              triggerClassName={buttonVariants({ variant: "outline" })}
            />
          </div>
        </div>
      )}
      <PortForm device={device} cell={cell} options={options} onDone={onDone} />
    </div>
  );
}

type FreeMode = "use" | "reserve" | "observed";
function FreeModeChoice({ value, onChange }: { value: FreeMode; onChange: (v: FreeMode) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">การใช้ port</legend>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["use", "กำหนดผู้ใช้งาน"],
            ["reserve", "จอง"],
            ["observed", "บริษัทใช้งาน"],
          ] as const
        ).map(([v, label]) => (
          <label key={v} className={choice}>
            <input type="radio" checked={value === v} onChange={() => onChange(v)} className="accent-primary" />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function MovePort({ deviceId, from, freePorts, onDone }: { deviceId: string; from: number; freePorts: number[]; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(movePort.bind(null, deviceId, from), {});
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  if (!freePorts.length) return null;
  return (
    <form onSubmit={keepValues(formAction)} className="flex flex-wrap items-center gap-2">
      <label htmlFor="to" className="sr-only">
        ย้ายไป port
      </label>
      <select id="to" name="to" defaultValue={freePorts[0]} className={cn(inputCls, "h-10 w-auto pr-8 text-sm")}>
        {freePorts.map((n) => (
          <option key={n} value={n}>
            port {n}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending} className={buttonVariants({ variant: "outline" })}>
        {pending ? "กำลังย้าย…" : "ย้ายไป port นี้"}
      </button>
      {(state.message || state.errors?.to) && <p className="basis-full text-sm text-danger">{state.message ?? state.errors?.to}</p>}
    </form>
  );
}

function PortForm({ device, cell, options, onDone }: { device: Device; cell: Cell; options: PortOptions; onDone: () => void }) {
  const p = cell.port;
  const [state, formAction, pending] = useActionState<FormState, FormData>(setPort.bind(null, device.id, cell.no), {});
  const e = state.errors ?? {};
  const [owner, setOwner] = useState<AssetOwnerType>(p?.ownerType ?? "CUSTOMER");
  const [customerId, setCustomerId] = useState(p?.ownerCustomer?.id ?? "");
  const [contractId, setContractId] = useState(p?.contract?.id ?? "");
  // เส้นทางเดิมของ port ที่ถูกซ่อนแล้วเลือกบันทึกไม่ได้ — เริ่มที่ "ไม่ผูก" เพื่อไม่ให้ส่งค่าที่ถูก disabled
  const hiddenRoute = p?.route && !options.routes.some((r) => r.id === p.route!.id) ? p.route : null;
  const [routeId, setRouteId] = useState(hiddenRoute ? "" : (p?.route?.id ?? ""));
  const [serviceType, setServiceType] = useState<BandwidthServiceType | "">(p?.serviceType ?? "");

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const contracts = options.contracts.filter((k) => k.customerId === customerId);
  const nameHint = owner === "PEA" ? (cell.hint?.label ?? "เช่น CSCS/SCPS, Teleprotection, AMI") : "ชื่อหน่วยงาน/บริษัทที่ใช้ port นี้";

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex flex-1 flex-col">
      <div className="flex flex-col gap-5 px-6 py-5 [&>*]:shrink-0">
        <FormMessage message={state.message} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">
            {p ? "เปลี่ยนผู้ใช้งาน" : "กำหนดผู้ใช้งาน"} <span className="text-danger" aria-hidden="true">*</span>
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {OWNERS.map((o) => (
              <label key={o} className={choice}>
                <input type="radio" name="ownerType" value={o} checked={owner === o} onChange={() => setOwner(o)} className="accent-primary" />
                {PORT_OWNER_LABEL[o]}
              </label>
            ))}
          </div>
          {e.ownerType && <p className="text-sm text-danger">{e.ownerType}</p>}
        </fieldset>

        {owner === "CUSTOMER" ? (
          <>
            <Field id="ownerCustomerId" label="คู่สัญญา" required error={e.ownerCustomerId}>
              <select
                {...fieldProps("ownerCustomerId", e.ownerCustomerId)}
                value={customerId}
                onChange={(x) => {
                  setCustomerId(x.target.value);
                  setContractId("");
                }}
                className={cn(inputCls, "h-11 pr-8")}
              >
                <option value="">— เลือกคู่สัญญา —</option>
                {options.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.companyName}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="contractId" label="สัญญา" hint={customerId && !contracts.length ? "คู่สัญญานี้ยังไม่มีสัญญาที่มีรายการ Bandwidth" : "ไม่บังคับ — สัญญาที่ฉบับล่าสุดมีรายการ Bandwidth"} error={e.contractId}>
              <select
                {...fieldProps("contractId", e.contractId)}
                value={contractId}
                onChange={(x) => setContractId(x.target.value)}
                disabled={!contracts.length && !contractId}
                className={cn(inputCls, "h-11 pr-8 disabled:opacity-60")}
              >
                <option value="">— ไม่ผูกสัญญา —</option>
                {contracts.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.contractNo}
                  </option>
                ))}
                {p?.contract && p.contract.id === contractId && !contracts.some((k) => k.id === contractId) && <option value={p.contract.id}>{p.contract.contractNo}</option>}
              </select>
            </Field>
          </>
        ) : (
          <Field id="ownerName" label={owner === "PEA" ? "ระบบงาน" : "ผู้ใช้งาน"} required error={e.ownerName}>
            <input {...fieldProps("ownerName", e.ownerName)} key={owner} defaultValue={p?.ownerType === owner ? (p.ownerName ?? "") : ""} maxLength={200} placeholder={nameHint} className={cn(inputCls, "h-11")} />
          </Field>
        )}

        <Field
          id="routeId"
          label="เส้นทาง"
          hint={hiddenRoute ? "เส้นทางนี้ถูกซ่อน — เลือก ‘ไม่ผูก’ หรือเส้นทางอื่นก่อนบันทึก" : "ไม่บังคับ — ถ้าเลือกสัญญา เส้นทางต้องเป็นเส้นทางที่สัญญานั้นใช้อยู่"}
          error={e.routeId}
        >
          <select {...fieldProps("routeId", e.routeId)} value={routeId} onChange={(x) => setRouteId(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
            <option value="">— ไม่ผูก —</option>
            {options.routes.map((r) => (
              <option key={r.id} value={r.id}>
                {routeText(r.origin, r.destination)}
              </option>
            ))}
            {hiddenRoute && (
              <option value={hiddenRoute.id} disabled>
                {routeText(hiddenRoute.origin, hiddenRoute.destination)} (ถูกซ่อน)
              </option>
            )}
          </select>
        </Field>

        <Field id="serviceType" label="Service type" error={e.serviceType}>
          <select {...fieldProps("serviceType", e.serviceType)} value={serviceType} onChange={(x) => setServiceType(x.target.value as BandwidthServiceType | "")} className={cn(inputCls, "h-11 pr-8")}>
            <option value="">— ไม่ระบุ —</option>
            {SERVICE_TYPES.map((s) => (
              <option key={s} value={s}>
                {SERVICE_TYPE_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
        {serviceType === "OTHER" && (
          <Field id="serviceTypeOther" label="ระบุ service type" required error={e.serviceTypeOther}>
            <input {...fieldProps("serviceTypeOther", e.serviceTypeOther)} defaultValue={p?.serviceTypeOther ?? ""} maxLength={200} placeholder="เช่น MPLS-TP, E1 over IP" className={cn(inputCls, "h-11")} />
          </Field>
        )}
        <Field id="note" label="หมายเหตุ" error={e.note}>
          <textarea {...fieldProps("note", e.note)} defaultValue={p?.note ?? ""} rows={2} maxLength={500} className={cn(inputCls, "min-h-20 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={cn(panelFooter, "mt-auto")}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}
