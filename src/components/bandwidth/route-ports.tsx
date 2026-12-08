"use client";

import { FormSelect } from "@/components/ui/form-select";
import { Clock3 } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { clearPort, linkRouteEnd, linkRouteEndNewSite, saveRoutePort, saveRoutePorts, type FormState } from "@/app/(app)/bandwidth/actions";
import { bindReservedPort, createObservedPortUsage, createPortReservation } from "@/app/(app)/reservations/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { BandwidthServiceType } from "@/generated/prisma/enums";
import type { AssignDevice, RouteContract, RouteEnd, RoutePort } from "@/lib/bandwidth/load-routes";
import { ReservationForm } from "@/components/reservations/reservation-form";
import { bulkPickable, heldByReservation, PORT_REASON_HINT, PORT_STATE_LABEL, portState, SETTABLE_PORT_STATES, type PortState, type SettablePortState } from "@/lib/bandwidth/port-state";
import { pickableDevices } from "@/lib/bandwidth/route-devices";
import { DEVICE_KIND_LABEL, NEW_DEVICE_PREFIX, SERVICE_TYPE_LABEL, SERVICE_TYPES } from "@/lib/bandwidth/standard";
import { formatDateTimeBE } from "@/lib/format";
import type { PairPort } from "@/lib/bandwidth/pairs";
import type { ReservedPort } from "@/lib/reservations/load";
import { cn } from "@/lib/utils";
import { PairEditSheet } from "./pair-edit-sheet";
import { PairPortSheet } from "./pair-port-sheet";
import { PickPortSheet } from "./pick-port-sheet";
import { PORT_CELL, PORT_DOT, ROUTE_FRAME } from "./port-tone";

const card = "rounded-card border border-border bg-card shadow-card";
const choice =
  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-input bg-surface px-3.5 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";

/** port หนึ่งช่องของอุปกรณ์ (ทุกสถานะ) — มาจาก loadAssignDevices */
type DevicePort = AssignDevice["ports"][number];

const serviceText = (p: { serviceType: BandwidthServiceType | null; serviceTypeOther: string | null }) => (p.serviceType ? (p.serviceType === "OTHER" ? (p.serviceTypeOther ?? "อื่น ๆ") : SERVICE_TYPE_LABEL[p.serviceType]) : null);
const ownerLabel = (p: DevicePort) => (p.status === "IN_USE" ? (p.owner ?? "ผู้ใช้งาน") : PORT_STATE_LABEL[portState(p)]);
/** สถานะเริ่มต้นของปุ่มเลือกในแผง = สถานะปัจจุบันของ port */
const radioOf = (s: PortState): SettablePortState => (s === "OTHER" ? "CUSTOMER" : s === "FREE" || s === "PEA" || s === "FAULTY" || s === "RESERVED" || s === "CUSTOMER" ? s : "FREE");

function StatusBadge({ state, className }: { state: PortState; className?: string }) {
  return <span className={cn("inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap", PORT_CELL[state], className)}>{PORT_STATE_LABEL[state]}</span>;
}

/**
 * ตาราง port ของอุปกรณ์ (แบบเดียวกับตาราง core ของ Fiber) ในหน้าเส้นทาง:
 * สีพื้นตามสถานะมาตรฐาน (น้ำเงินเข้ม = บริษัทใช้งาน, เขียวอมฟ้า = กฟภ. ใช้งาน, ม่วง = จอง, แดง = ชำรุด, ขาว = ว่าง) และ port ของเส้นทางนี้มีกรอบเหลืองรอบช่อง — กดช่องเพื่อดูรายละเอียด/กำหนดสถานะ
 * อุปกรณ์ที่เลือกได้ = อุปกรณ์ที่ปลายเส้นทางที่ผูกสถานที่แล้ว; ถ้าไม่มีปลายผูกเลยแสดงอุปกรณ์ทั้งหมด (ไม่ให้ตัน)
 */
export function RoutePorts({
  routeId,
  routeName,
  ends,
  ports,
  devices: all,
  contracts,
  reserved,
  customers,
  canEdit,
  partners = {},
  sites = [],
}: {
  routeId: string;
  /** ชื่อเส้นทางแสดงในแผงระบุ port */
  routeName: string;
  ends: RouteEnd[];
  ports: RoutePort[];
  devices: AssignDevice[];
  contracts: RouteContract[];
  /** บริษัททั้งหมด — ใช้ในฟอร์มใบจอง (เลือกบริษัทผู้ขอ) */
  customers: { id: string; companyName: string }[];
  /** port ที่ กบข. ยืนยันการจองแล้วและยังไม่ผูกสัญญา (ทุกอุปกรณ์) — port ที่รอยืนยันผูกไม่ได้ */
  reserved: ReservedPort[];
  canEdit: boolean;
  /** "deviceId:portNo" → port คู่ของวงจร (อีกปลาย) */
  partners?: Record<string, string>;
  /** สถานที่ทั้งหมด — ผูกสถานที่ให้ปลายที่ยังไม่ผูก (เลือกได้จากช่องอุปกรณ์) */
  sites?: { id: string; name: string }[];
}) {
  const linked = ends.some((e) => e.siteId);
  const devices = pickableDevices({ ends, routePortDeviceIds: ports.map((p) => p.deviceId), all, hasContracts: contracts.length > 0, canEdit });
  const first = devices.find((d) => d.id === ports[0]?.deviceId) ?? devices.find((d) => d.kind === "ACCESS_SWITCH") ?? devices[0];
  const [deviceId, setDeviceId] = useState(first?.id ?? "");
  const [openNo, setOpenNo] = useState<number | null>(null);
  // กด "ระบุ port" ของสัญญา → แผงเลือก port ว่างจากตาราง (เลือกได้หลาย port ตามจำนวนวงจรที่ยังขาด) → บันทึก (ผู้ใช้งานมาจากสัญญา จึงไม่ต้องกรอกอะไรอีก)
  const [pickFor, setPickFor] = useState<string | null>(null);
  // port ที่กำลังเลือกคู่ให้ (กดจากแผง port) → แผงเลือก port อีกปลาย
  const [pairFor, setPairFor] = useState<{ port: PairPort; side: "ต้นทาง" | "ปลายทาง" } | null>(null);
  // แก้ไขคู่ของ port ที่จับคู่แล้ว (ต้องระบุเหตุผล)
  const [editPair, setEditPair] = useState<{ port: PairPort; side: "ต้นทาง" | "ปลายทาง"; partner: string } | null>(null);
  // อุปกรณ์ที่เลือกหายไปหลังบันทึก (อุปกรณ์เริ่มต้นกลายเป็นของจริง) → กลับไปตัวแรก
  // เลือกหลาย port (เหมือนเลือกหลาย core ของ Fiber): เปิดโหมด → กดเลือก port → "กำหนดสถานะ n port"
  const [multi, setMulti] = useState(false);
  const [rawPicks, setPicks] = useState<number[]>([]);
  const [bulkNumbers, setBulkNumbers] = useState<number[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const device = devices.find((d) => d.id === deviceId) ?? first;
  // ปลายที่ยังไม่ผูกสถานที่ (อีกปลายผูกแล้ว) — แสดงในช่องอุปกรณ์ด้วย เลือกแล้วผูกสถานที่ได้ทันที (ไม่ต้องไป "แก้ไขเส้นทาง")
  const unlinked = canEdit && linked ? ends.filter((e) => !e.siteId && e.name) : [];
  const unlinkedEnd = unlinked.find((e) => `${UNLINKED}${e.role}` === deviceId);
  const isNewDevice = !!device?.id.startsWith(NEW_DEVICE_PREFIX);
  const byNo = new Map((device?.ports ?? []).map((p) => [p.portNo, p]));
  const cells = device ? Array.from({ length: device.portCount }, (_, i) => i + 1) : [];
  /** สีพื้น = สถานะตามมาตรฐาน (บริษัทใช้งานทุกเส้นทาง = น้ำเงินเข้ม); port ของเส้นทางนี้แยกด้วยกรอบ (mine) ไม่ใช่สี */
  const stateOf = (n: number): PortState => {
    const s = portState(byNo.get(n)); // ชำรุด / จอง (ตั้งจากแผง หรือการจอง reservationId ถือไว้ที่ยังไม่ผูกสัญญา)
    return s === "OTHER" ? "CUSTOMER" : s;
  };
  const mine = (n: number) => byNo.get(n)?.routeId === routeId;
  /** ผูกกับเส้นทางอื่นแล้ว → แสดงจาง ให้ port ของเส้นทางนี้เด่น (ยังกดดูรายละเอียดได้); port ที่ยังไม่ผูกเส้นทาง (เช่น ใบจองที่ยืนยันแล้วรอผูก) ไม่จาง */
  const elsewhere = (n: number) => {
    const p = byNo.get(n);
    return !!p && p.status === "IN_USE" && !!p.routeId && p.routeId !== routeId;
  };
  // port ที่การจองถือไว้ของอุปกรณ์ที่เลือก (ชื่อหน่วยงานที่จอง) + ที่ผูกได้ = อุปกรณ์ที่ปลายเส้นทาง (server ตรวจซ้ำ)
  const held = new Map(reserved.filter((r) => r.deviceId === device?.id).map((r) => [r.portNo, r]));
  const bindable = reserved.filter((r) => devices.some((d) => d.id === r.deviceId));
  const pickable = (n: number) => bulkPickable(byNo.get(n), routeId, canEdit, held.has(n));
  // เลือกค้างไว้แล้ว port เปลี่ยนสถานะ/อุปกรณ์เปลี่ยน → ตัด port ที่เลือกไม่ได้แล้วออกเอง
  const picks = rawPicks.filter((n) => n <= (device?.portCount ?? 0) && pickable(n));
  const togglePicking = () => {
    setMulti((v) => !v);
    setPicks([]);
  };
  const togglePick = (n: number) => setPicks((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n].sort((a, b) => a - b)));
  const bulkDone = () => {
    setBulkOpen(false);
    setMulti(false);
    setPicks([]);
  };
  const count = (s: PortState) => cells.filter((n) => stateOf(n) === s).length;
  const legend = [
    ["CUSTOMER", "บริษัทใช้งาน"],
    ["RESERVED", "จอง"],
    ["PEA", "กฟภ. ใช้งาน"],
    ["FAULTY", "ชำรุด"],
    ["FREE", "ว่าง"],
  ] as const;
  // "รอระบุ port" = สัญญาที่ port ที่ระบุแล้วน้อยกว่าจำนวนวงจรของสัญญา (โดยทั่วไป 1 วงจร = 1 port; กรณีพิเศษ เช่น VLAN ระบุน้อยกว่าได้ — ป้ายยังขึ้นจนกว่าจะครบ)
  const need = (k: RouteContract) => k.circuitCount ?? 1;
  const given = (k: RouteContract) => ports.filter((p) => p.status === "IN_USE" && p.contractId === k.id).length;
  const waiting = contracts.filter((k) => given(k) < need(k));
  const waitingPorts = waiting.reduce((s, k) => s + need(k) - given(k), 0);
  const picking = contracts.find((k) => k.id === pickFor);
  const free = count("FREE");
  const open = openNo ? byNo.get(openNo) : undefined;

  return (
    <section aria-labelledby="ports-title" className={cn(card, "min-w-0 px-5 py-5 sm:px-6")}>
      <h2 id="ports-title" className="text-lg font-semibold">
        port บนอุปกรณ์
      </h2>
      <p className="mb-4 text-sm text-ink-muted">{!device ? "ยังไม่มีอุปกรณ์" : canEdit ? "กด port เพื่อดูรายละเอียดและกำหนดสถานะ (ว่าง / กฟภ. ใช้งาน / ชำรุด / จอง / บริษัทใช้งาน)" : "กด port เพื่อดูรายละเอียด"}</p>

      {!device ? (
        <p className="rounded-control border border-dashed border-border px-4 py-8 text-center text-sm text-ink-muted">
          {canEdit
            ? `กด “เพิ่มอุปกรณ์” ด้านบนก่อน (${linked ? "เลือกติดตั้งที่ต้นทางหรือปลายทาง" : "เลือกสถานที่ติดตั้ง"} · ค่าเริ่มต้น Access Switch 48 port) แล้วจึงกำหนด port ให้เส้นทางนี้`
            : "ยังไม่มีอุปกรณ์ที่เส้นทางนี้"}
        </p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <label htmlFor="device" className="sr-only">
              อุปกรณ์
            </label>
            <FormSelect id="device" value={unlinkedEnd ? deviceId : device.id} onChange={(e) => { setDeviceId(e.target.value); setPicks([]); }} className={cn(inputCls, "h-10 w-auto max-w-full pr-8 text-sm")}>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.role ? `${d.role}: ` : ""}
                  {d.siteName} · {d.name} ({DEVICE_KIND_LABEL[d.kind]})
                </option>
              ))}
              {unlinked.map((e) => (
                <option key={e.role} value={`${UNLINKED}${e.role}`}>
                  {e.role}: {e.name} (ยังไม่ผูกสถานที่)
                </option>
              ))}
            </FormSelect>
            {unlinkedEnd ? null : isNewDevice ? (
              <span className="text-sm text-ink-muted">ยังไม่มีอุปกรณ์ — กำหนด port แรกแล้วระบบสร้าง Access Switch 48 port ที่ {device.siteName} ให้</span>
            ) : (
              <Link href={`/bandwidth/devices/${device.id}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                ดูอุปกรณ์นี้
              </Link>
            )}
            {!unlinkedEnd && (
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-[4px] bg-surface ring-2 ring-button-gold ring-offset-1 ring-offset-card" />
                เส้นทางนี้ (กรอบ) <span className="font-semibold text-ink tabular-nums">{cells.filter(mine).length}</span>
              </li>
              {cells.some(elsewhere) && (
                <li className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="size-3 rounded-[4px] bg-primary opacity-35" />
                  เส้นทางอื่น (จาง) <span className="font-semibold text-ink tabular-nums">{cells.filter(elsewhere).length}</span>
                </li>
              )}
              {legend
                .filter(([k]) => count(k) > 0 || k === "CUSTOMER" || k === "FREE")
                .map(([k, label]) => (
                  <li key={k} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className={cn("size-3 rounded-[4px]", PORT_DOT[k])} />
                    {label} <span className="font-semibold text-ink tabular-nums">{count(k)}</span>
                  </li>
                ))}
            </ul>
            )}
          </div>
          {unlinkedEnd ? (
            <LinkEnd routeId={routeId} end={unlinkedEnd} sites={sites} onLinked={(siteId) => setDeviceId(`${NEW_DEVICE_PREFIX}${siteId}`)} />
          ) : (
          <>
          {canEdit && (
            <div className="mb-3 flex justify-end">
              <button type="button" aria-pressed={multi} onClick={togglePicking} className={cn(buttonVariants({ variant: "outline", size: "lg" }), multi && "border-brand-purple bg-brand-purple-soft text-primary")}>
                {multi ? "เลิกเลือก" : "เลือกหลาย port"}
              </button>
            </div>
          )}
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2" aria-label={multi ? "เลือก port ที่จะกำหนดสถานะ" : `port ทั้ง ${device.portCount} port`}>
            {cells.map((n) => {
              const p = byNo.get(n);
              const label = held.has(n) ? `port ${n} — ${heldByReservation(p ?? {}) ? "จอง" : "บริษัทใช้งาน"}: ${held.get(n)!.orgName}` : p ? `port ${n} — ${ownerLabel(p)}${p.contractNo ? ` (${p.contractNo})` : ""}${mine(n) ? " · เส้นทางนี้" : ""}${partners[`${device.id}:${n}`] ? ` · คู่กับ ${partners[`${device.id}:${n}`]}` : ""}` : `port ${n} — ว่าง`;
              return (
                <li key={n}>
                  <button
                    type="button"
                    onClick={() => (multi ? togglePick(n) : setOpenNo(n))}
                    aria-label={multi && !pickable(n) ? `${label} — เลือกไม่ได้` : label}
                    aria-pressed={multi && pickable(n) ? picks.includes(n) : undefined}
                    title={label}
                    disabled={multi ? !pickable(n) : !canEdit && !p}
                    className={cn("flex h-14 w-full items-center justify-center rounded-control border text-base font-semibold tabular-nums outline-none transition-shadow hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", PORT_CELL[stateOf(n)], mine(n) && ROUTE_FRAME, elsewhere(n) && "opacity-35 hover:opacity-70", multi && (picks.includes(n) ? "ring-2 ring-brand-purple" : !pickable(n) && "cursor-not-allowed opacity-45"))}
                  >
                    {n}
                  </button>
                </li>
              );
            })}
          </ul>
          {multi && (
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-control border border-brand-purple/40 bg-brand-purple-soft px-4 py-3">
              <p className="min-w-0 flex-1 basis-48 text-sm tabular-nums" aria-live="polite">
                {picks.length ? (
                  <>
                    เลือกแล้ว <span className="font-semibold text-primary">{picks.length}</span> port <span className="text-ink-muted">· port {picks.join(", ")}</span>
                  </>
                ) : (
                  <span className="text-ink-muted">กดเลือก port ที่จะกำหนดสถานะหรือจอง (port ที่ผูกสัญญา อยู่ในใบจอง หรือเป็นของเส้นทางอื่น เลือกไม่ได้)</span>
                )}
              </p>
              <button
                type="button"
                disabled={!picks.length}
                onClick={() => {
                  setBulkNumbers(picks);
                  setBulkOpen(true);
                }}
                className={buttonVariants({ size: "lg" })}
              >
                กำหนดสถานะ {picks.length} port
              </button>
            </div>
          )}
          </>
          )}
        </>
      )}

      {waiting.length > 0 && (
        <div className="mt-5 rounded-xl border border-brand-gold/50 bg-brand-gold/10 px-4 py-3.5">
          <h3 className="flex items-center gap-2 font-semibold">
            <Clock3 className="size-4 shrink-0 text-brand-gold" aria-hidden="true" />
            รอระบุ {waitingPorts} port
          </h3>
          <p className="mt-0.5 text-sm text-ink-muted">สัญญาใช้เส้นทางนี้แล้วแต่ยังระบุ port ไม่ครบ (1 วงจร = 1 port) — ไม่นับรวมกับ “ว่าง”</p>
          <ul className="mt-3 divide-y divide-brand-gold/25">
            {waiting.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                <div className="min-w-0 flex-1 basis-52">
                  <p className="font-medium break-words">{k.companyName}</p>
                  <Link href={`/contracts/${k.id}`} className="rounded-sm text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                    {k.contractNo}
                  </Link>
                </div>
                <p className="text-sm whitespace-nowrap tabular-nums">
                  <span className="text-lg font-semibold text-primary">{need(k) - given(k)}</span> <span className="text-ink-muted">port</span>
                  <span className="block text-xs text-ink-muted">
                    ระบุแล้ว {given(k)} จาก {need(k)} วงจร
                  </span>
                </p>
                {canEdit && device && free > 0 && (
                  <button
                    type="button"
                    onClick={() => setPickFor(k.id)}
                    className={cn(buttonVariants({ variant: "outline" }), "shrink-0")}>
                    ระบุ port
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {picking && device && (
        <PickPortSheet
          key={picking.id}
          open
          onClose={() => setPickFor(null)}
          routeId={routeId}
          routeName={routeName}
          contract={picking}
          left={Math.max(1, need(picking) - given(picking))}
          devices={devices}
          initialDeviceId={device.id}
        />
      )}

      {editPair && (
        <PairEditSheet
          key={editPair.port.id}
          routeId={routeId}
          port={editPair.port}
          side={editPair.side}
          partner={editPair.partner}
          candidates={ports.filter((x) => x.status === "IN_USE" && x.siteId !== editPair.port.siteId && x.pairKey !== editPair.port.pairKey)}
          onClose={() => setEditPair(null)}
        />
      )}

      {pairFor && (
        <PairPortSheet
          key={pairFor.port.id}
          routeId={routeId}
          port={pairFor.port}
          side={pairFor.side}
          devices={devices.filter((d) => d.role && d.role !== pairFor.side)}
          otherEnd={ends.find((e) => e.role !== pairFor.side) ?? { name: "", siteId: null }}
          sites={sites}
          onClose={() => setPairFor(null)}
        />
      )}

      <SidePanel open={openNo !== null && !!device} onClose={() => setOpenNo(null)} eyebrow={device?.role ? `${device.role} · ${device.siteName} · ${device.name}` : device ? `${device.siteName} · ${device.name}` : "รายละเอียด port"} title={openNo ? `port ${openNo}` : "port"}>
        {/* key = เลข port เท่านั้น: อุปกรณ์เริ่มต้น (new:…) กลายเป็นของจริงตอนบันทึกครั้งแรก ถ้า key ตามอุปกรณ์แผงจะถูกสร้างใหม่ก่อนปิด */}
        {openNo && device && (
          <PortPanel
            key={openNo}
            routeId={routeId}
            device={device}
            portNo={openNo}
            port={open}
            contracts={contracts}
            customers={customers}
            canEdit={canEdit}
            held={held.get(openNo)}
            partner={partners[`${device.id}:${openNo}`]}
            endRole={device.role as "ต้นทาง" | "ปลายทาง" | undefined}
            onPair={
              ends.length > 1 && device.role && open
                ? () => {
                    const row = ports.find((x) => x.deviceId === device.id && x.portNo === openNo);
                    if (!row) return;
                    setPairFor({ port: row, side: device.role as "ต้นทาง" | "ปลายทาง" });
                    setOpenNo(null);
                  }
                : undefined
            }
            onEditPair={
              ends.length > 1 && device.role && open
                ? () => {
                    const row = ports.find((x) => x.deviceId === device.id && x.portNo === openNo);
                    if (!row) return;
                    setEditPair({ port: row, side: device.role as "ต้นทาง" | "ปลายทาง", partner: partners[`${device.id}:${openNo}`] ?? "" });
                    setOpenNo(null);
                  }
                : undefined
            }
            bindable={bindable}
            onDone={() => setOpenNo(null)}
          />
        )}
      </SidePanel>

      {canEdit && device && (
        <SidePanel open={bulkOpen} onClose={() => setBulkOpen(false)} eyebrow={`port ${bulkNumbers.join(", ")}`} title="กำหนดสถานะหลาย port">
          {bulkOpen && <BulkPortPanel routeId={routeId} device={device} numbers={bulkNumbers} byNo={byNo} customers={customers} onDone={bulkDone} />}
        </SidePanel>
      )}
    </section>
  );
}

const UNLINKED = "unlinked:";
const NEW_SITE = "__new_site__";

/** ปลายเส้นทางที่ยังไม่ผูกสถานที่: เลือกสถานที่แล้วผูก → มีอุปกรณ์ให้กำหนด port ที่ปลายนั้น (ไม่มีอุปกรณ์ = Access Switch 48 port สร้างให้ตอนกำหนด port แรก) */
function LinkEnd({ routeId, end, sites, onLinked }: { routeId: string; end: RouteEnd; sites: { id: string; name: string }[]; onLinked: (siteId: string) => void }) {
  // ชื่อปลายตรงกับสถานที่ในทะเบียน = เลือกไว้; ไม่ตรง = ค่าเริ่มต้น "เพิ่มสถานที่ใหม่ชื่อนี้"
  const [siteId, setSiteId] = useState(sites.find((s) => s.name === end.name)?.id ?? NEW_SITE);
  const [msg, setMsg] = useState<string>();
  const [saving, start] = useTransition();
  return (
    <div className="flex flex-col gap-3 rounded-control border border-dashed border-border px-4 py-5">
      <p className="text-sm">
        <span className="font-medium">
          {end.role} “{end.name}”
        </span>{" "}
        <span className="text-ink-muted">ยังไม่ผูกสถานที่ในทะเบียน จึงยังไม่มีอุปกรณ์ให้เลือก port — เพิ่มเป็นสถานที่ใหม่ หรือเลือกสถานที่ที่มีอยู่แล้วกดผูก</span>
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label htmlFor="link-site" className="sr-only">
          สถานที่{end.role}
        </label>
        <FormSelect id="link-site" value={siteId} onChange={(e) => setSiteId(e.target.value)} className={cn(inputCls, "h-11 min-w-64 flex-1 pr-8 text-sm")}>
          <option value={NEW_SITE}>+ เพิ่มสถานที่ใหม่ “{end.name}”</option>
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </FormSelect>
        <button
          type="button"
          disabled={!siteId || saving}
          onClick={() =>
            start(async () => {
              const r = siteId === NEW_SITE ? await linkRouteEndNewSite(routeId, end.role, end.name) : await linkRouteEnd(routeId, end.role, siteId);
              if (r.ok && r.siteId) onLinked(r.siteId);
              else setMsg(r.message ?? Object.values(r.errors ?? {})[0]);
            })
          }
          className={buttonVariants({ size: "lg" })}
        >
          {saving ? "กำลังบันทึก…" : siteId === NEW_SITE ? "เพิ่มสถานที่และผูก" : `ผูกสถานที่${end.role}`}
        </button>
      </div>
      <FormMessage message={msg} />
    </div>
  );
}

/** แผงรายละเอียด port — หน้าตาเดียวกับแผง core ของ Fiber: สถานะปัจจุบัน / ผู้ใช้งาน / กำหนดสถานะ (ปุ่มเลือก) / บันทึกสถานะ */
function PortPanel({
  routeId,
  device,
  portNo,
  port: p,
  contracts,
  customers,
  canEdit,
  held,
  partner,
  onPair,
  onEditPair,
  endRole,
  bindable,
  onDone,
}: {
  routeId: string;
  device: AssignDevice;
  portNo: number;
  port: DevicePort | undefined;
  contracts: RouteContract[];
  customers: { id: string; companyName: string }[];
  canEdit: boolean;
  /** port นี้ถูกการจองถือไว้ (ยังไม่ผูกสัญญา) */
  held: ReservedPort | undefined;
  /** port คู่ของวงจร (อีกปลาย) */
  partner?: string;
  /** กดแล้วเปิดแผงเลือก port อีกปลายให้ port นี้ (เฉพาะ port ของเส้นทางนี้ที่ยังไม่มีคู่ในเส้นทางสองปลาย) */
  onPair?: () => void;
  onEditPair?: () => void;
  /** ปลายของอุปกรณ์ที่เลือก (ต้นทาง/ปลายทาง) */
  endRole?: "ต้นทาง" | "ปลายทาง";
  /** port ที่จองไว้ซึ่งผูกกับเส้นทางนี้ได้ (อุปกรณ์ที่ปลายเส้นทาง) */
  bindable: ReservedPort[];
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveRoutePort.bind(null, routeId, !p), {});
  const [clearing, startClearing] = useTransition();
  const [clearErr, setClearErr] = useState("");
  const [editing, setEditing] = useState(false);
  const current = portState(p);
  // port ที่มีผู้ใช้แล้วของเส้นทางอื่นแก้ที่นี่ไม่ได้ (ดู/ไปหน้าเส้นทางนั้น); ว่าง/ชำรุด/จอง/ของเส้นทางนี้ แก้ได้
  const editable = canEdit && (!p || p.status !== "IN_USE" || p.routeId === routeId);

  const [radio, setRadio] = useState<SettablePortState>(radioOf(current));
  const [contractId, setContractId] = useState(p?.contractId && contracts.some((k) => k.id === p.contractId) ? p.contractId : !p && contracts.length === 1 ? contracts[0].id : "");
  const [serviceType, setServiceType] = useState<BandwidthServiceType | "">(p?.serviceType ?? "");

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const info = (
    <dl className="flex flex-col gap-4">
      <div>
        <dt className="mb-1.5 text-sm text-ink-muted">สถานะปัจจุบัน</dt>
        <dd>
          <StatusBadge state={current} />
        </dd>
      </div>
      <div>
        <dt className="mb-1 text-sm text-ink-muted">ผู้ใช้งาน</dt>
        <dd>
          {p?.status === "IN_USE" ? (
            <>
              {/* port กฟภ.: ผู้ใช้งาน = หน่วยงาน/ผู้รับผิดชอบ, ระบบงานแสดงบรรทัดถัดไป (ข้อมูลเดิมที่ยังไม่มีผู้ใช้งานแสดงชื่อระบบงานอย่างเดียว) */}
              <span className="font-medium break-words">{p.ownerType === "PEA" && p.ownerUnit ? p.ownerUnit : (p.owner ?? "ผู้ใช้งาน")}</span>
              {p.ownerType === "PEA" && p.ownerUnit && p.owner && <span className="mt-0.5 block text-sm text-ink-muted break-words">ระบบงาน {p.owner}</span>}
              {p.contractId && p.contractNo && (
                <Link href={`/contracts/${p.contractId}`} className="mt-0.5 block w-fit rounded-sm text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
                  สัญญา {p.contractNo}
                </Link>
              )}
            </>
          ) : (
            <span className="text-ink-subtle">ยังไม่มีผู้ใช้งาน</span>
          )}
        </dd>
      </div>
      {p && p.routeId && p.routeId !== routeId && (
        <div>
          <dt className="mb-1 text-sm text-ink-muted">เส้นทาง</dt>
          <dd>
            <Link href={`/bandwidth/routes/${p.routeId}`} className="rounded-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
              {p.routeName ?? "ดูเส้นทางของ port นี้"}
            </Link>
          </dd>
        </div>
      )}
      {canEdit && onPair && p?.routeId === routeId && p.status === "IN_USE" && !partner && (
        <div>
          <dt className="mb-1 text-sm text-ink-muted">วงจร</dt>
          <dd className="flex flex-col items-start gap-2">
            <span className="text-sm text-ink-muted">ยังไม่มีคู่ — เลือก port ที่อีกปลายของเส้นทางให้เป็นวงจรเดียวกัน</span>
            <button type="button" onClick={onPair} className={buttonVariants({ variant: "outline" })}>
              เลือก port {endRole === "ต้นทาง" ? "ปลายทาง" : "ต้นทาง"}ให้คู่กัน
            </button>
          </dd>
        </div>
      )}
      {p?.routeId && partner && (
        <div>
          <dt className="mb-1 text-sm text-ink-muted">คู่กับ (อีกปลายของวงจร)</dt>
          <dd className="flex flex-col items-start gap-2">
            <span className="font-medium break-words">{partner}</span>
            {canEdit && onEditPair && (
              <button type="button" onClick={onEditPair} className={buttonVariants({ variant: "outline" })}>
                แก้ไขคู่
              </button>
            )}
          </dd>
        </div>
      )}
      {p && serviceText(p) && (
        <div>
          <dt className="mb-1 text-sm text-ink-muted">Service type</dt>
          <dd>{serviceText(p)}</dd>
        </div>
      )}
      {p?.note && (
        <div>
          <dt className="mb-1 text-sm text-ink-muted">{p.status === "IN_USE" ? "หมายเหตุ" : "เหตุผล"}</dt>
          <dd className="break-words whitespace-pre-line">{p.note}</dd>
        </div>
      )}
      {p && (
        <p className="text-sm text-ink-subtle">
          บันทึกเมื่อ {formatDateTimeBE(p.updatedAt)} · โดย {p.updatedBy}
        </p>
      )}
    </dl>
  );

  // port ที่การจอง (Reservation) ถือไว้: จัดการที่หน้าการจอง — ที่นี่ผูกเข้ากับสัญญาของเส้นทางนี้ได้เท่านั้น (ReservedPicker)
  if (held) {
    return (
      <>
        <div className={panelBody}>
          {info}
          <p className="text-sm text-ink-muted">{!p || heldByReservation(p) ? `port นี้จองไว้ให้ ${held.orgName}` : `${held.orgName} ใช้งาน port นี้อยู่ — ยังไม่ได้ผูกกับสัญญา`}</p>
          {canEdit && (!p || heldByReservation(p)) && <ReservedPicker routeId={routeId} contracts={contracts} rows={bindable.some((r) => r.deviceId === held.deviceId && r.portNo === held.portNo) ? [held] : []} onDone={onDone} />}
        </div>
        <div className={panelFooter}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
        </div>
      </>
    );
  }

  // port ที่มีสถานะอยู่แล้ว: เปิดมาเป็นหน้ารายละเอียดก่อน (เหมือนแผง core ของ Fiber) กด "แก้ไขสถานะ" ค่อยขึ้นฟอร์ม; port ว่างขึ้นฟอร์มเลย
  if (editable && p && !editing) {
    return (
      <>
        <div className={panelBody}>{info}</div>
        <div className={panelFooter}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
          <button type="button" onClick={() => setEditing(true)} className={buttonVariants({ variant: "outline", size: "lg" })}>
            แก้ไขสถานะ
          </button>
        </div>
      </>
    );
  }

  if (!editable) {
    return (
      <>
        <div className={panelBody}>
          {info}
          {canEdit && p?.status === "IN_USE" && (
            <p className="rounded-control bg-brand-purple-soft px-4 py-3 text-sm leading-relaxed text-ink-muted">
              {heldByReservation(p) ? "port นี้อยู่ในใบจองที่รอ กบข. ยืนยันจอง — จัดการที่หน้าการจอง ผูกเข้าสัญญาได้หลังยืนยัน" : "port นี้ใช้งานตามเส้นทางอื่น — เปลี่ยนสถานะได้ที่หน้าเส้นทางนั้น"}
            </p>
          )}
        </div>
        <div className={panelFooter}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
        </div>
      </>
    );
  }

  const e = state.errors ?? {};
  const inUse = radio === "PEA" || radio === "CUSTOMER";
  // ฟอร์มส่งสถานะจริง: ว่าง = ล้างแถว (ไม่ส่ง), บริษัทใช้งาน ไม่เลือกสัญญา = ผู้ใช้อื่นกรอกชื่อ (OTHER)
  const status = radio === "FAULTY" || radio === "RESERVED" ? radio : "IN_USE";
  const ownerType = radio === "PEA" ? "PEA" : radio === "CUSTOMER" && !contractId ? "OTHER" : "";

  const onSubmit = (ev: React.FormEvent<HTMLFormElement>) => {
    if (radio !== "FREE") return keepValues(formAction)(ev);
    ev.preventDefault();
    if (!p) return onDone();
    startClearing(async () => {
      const r = await clearPort(device.id, portNo);
      if (r.ok) onDone();
      else setClearErr(r.message ?? "บันทึกไม่สำเร็จ");
    });
  };

  // บน port ว่าง "จอง" = ใบจองจริง และ "บริษัทใช้งาน" = บันทึกการใช้งาน (หน่วยงานภายนอกใช้อยู่แล้ว ผูกสัญญาทีหลัง) — ทั้งสองเป็นของระบบการจอง
  // เหมือนแผง core ของ Fiber และหน้าอุปกรณ์; ต้องมีอุปกรณ์จริง (อุปกรณ์เริ่มต้น new:… ยังไม่มีให้ผูกใบ) — ถ้าสัญญาของเส้นทางนี้ใช้ ให้กด "ระบุ port" ในกล่องรอระบุ port
  // port ที่ชำรุด/ใช้งานอยู่จองไม่ได้ จึงไม่แสดงตัวเลือก "จอง" ยกเว้นป้าย "จอง" แบบเดิม (status RESERVED) ที่ยังแก้/ปลดได้
  const choices = (
    <fieldset className="flex flex-col gap-2 border-t border-divider pt-5" aria-describedby={e.status ? "status-error" : undefined}>
      <legend className="float-left mb-2 w-full text-sm font-medium">กำหนดสถานะ</legend>
      <div className="grid grid-cols-2 gap-2">
        {SETTABLE_PORT_STATES.filter((s) => s !== "RESERVED" || !p || p.status === "RESERVED").map((s) => {
          return (
                        <label key={s} className={choice}>
              <input type="radio" name="radio" value={s} checked={radio === s} onChange={() => setRadio(s)} className="accent-primary" />
              {s === "RESERVED" && p ? "จอง (ป้ายเดิม)" : PORT_STATE_LABEL[s]}
            </label>
          );
        })}
      </div>
      {e.status && (
        <p id="status-error" className="text-sm text-danger">
          {e.status}
        </p>
      )}
    </fieldset>
  );

  // port ว่าง + เลือก "จอง" → ฟอร์มใบจองจริง (ผู้ขอ/หน่วยงาน/เหตุผล + แนบเอกสาร) ขึ้นในแผงการจอง รอ กบข. ยืนยันจอง แล้วผูกสัญญา;
  // เลือก "บริษัทใช้งาน" → ฟอร์ม "บันทึกการใช้งาน" (หน่วยงานภายนอกใช้อยู่แล้ว ยังไม่มีสัญญา — ยืนยันทันที ผูกสัญญาภายหลังที่ "ใช้ port ที่จองไว้") เหมือนแผง core ของ Fiber
  if (!p && (radio === "RESERVED" || radio === "CUSTOMER")) {
    const seen = radio === "CUSTOMER";
    return (
      <ReservationForm
        action={seen ? createObservedPortUsage.bind(null, device.id) : createPortReservation.bind(null, device.id)}
        customers={customers}
        itemsText={seen ? `บันทึกว่า port ${portNo} มีบริษัทใช้งานอยู่` : `จอง port ${portNo}`}
        submitLabel={seen ? "บันทึกการใช้งาน" : "จอง port นี้"}
        onDone={onDone}
        header={
          <>
            {info}
            {choices}
          </>
        }
        observed={seen}
        withFiles
      >
        <input type="hidden" name="ports" value={String(portNo)} />
        {/* บันทึก "บริษัทใช้งาน" จากหน้าเส้นทาง = port ของเส้นทางนี้ (กรอบเหลือง + จับคู่ปลายทางได้) */}
        <input type="hidden" name="routeId" value={routeId} />
      </ReservationForm>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        {info}
        <FormMessage message={state.message ?? clearErr} />
        <input type="hidden" name="deviceId" value={device.id} />
        <input type="hidden" name="portNo" value={portNo} />
        <input type="hidden" name="status" value={status} />
        {ownerType && <input type="hidden" name="ownerType" value={ownerType} />}
        {e.portNo && <p className="text-sm text-danger">{e.portNo}</p>}
        {e.routeId && <p className="text-sm text-danger">{e.routeId}</p>}
        {choices}

        {radio === "PEA" && (
          <>
            <Field id="ownerUnit" label="ผู้ใช้งาน" required hint="หน่วยงาน/ผู้รับผิดชอบ" error={e.ownerUnit}>
              <input {...fieldProps("ownerUnit", e.ownerUnit)} defaultValue={p?.ownerType === "PEA" ? (p.ownerUnit ?? "") : ""} maxLength={200} placeholder="เช่น กฟจ.ตัวอย่าง แผนกสื่อสาร" className={cn(inputCls, "h-11")} />
            </Field>
            <Field id="ownerName" label="ระบบงาน" required error={e.ownerName}>
              <input {...fieldProps("ownerName", e.ownerName)} defaultValue={p?.ownerType === "PEA" ? (p.owner ?? "") : ""} maxLength={200} placeholder="เช่น CSCS/SCPS, Teleprotection, AMI" className={cn(inputCls, "h-11")} />
            </Field>
          </>
        )}
        {radio === "CUSTOMER" && (
          <>
            {contracts.length > 0 && (
              <Field id="contractId" label="สัญญา" hint="ผู้ใช้งาน = บริษัทของสัญญาที่เลือก · ไม่เลือก = หน่วยงานอื่นที่ใช้อยู่ (กรอกชื่อ)" error={e.contractId}>
                <FormSelect {...fieldProps("contractId", e.contractId)} value={contractId} onChange={(x) => setContractId(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
                  <option value="">— ไม่ผูกสัญญา (กรอกชื่อ) —</option>
                  {contracts.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.contractNo} · {k.companyName}
                    </option>
                  ))}
                </FormSelect>
              </Field>
            )}
            {!contractId && (
              <Field id="ownerName" label="ผู้ใช้งาน" required error={e.ownerName}>
                <input {...fieldProps("ownerName", e.ownerName)} defaultValue={p?.ownerType === "OTHER" ? (p.owner ?? "") : ""} maxLength={200} placeholder="ชื่อหน่วยงาน/บริษัทที่ใช้ port นี้" className={cn(inputCls, "h-11")} />
              </Field>
            )}
          </>
        )}
        {inUse && (
          <>
            <Field id="serviceType" label="Service type" error={e.serviceType}>
              <FormSelect {...fieldProps("serviceType", e.serviceType)} value={serviceType} onChange={(x) => setServiceType(x.target.value as BandwidthServiceType | "")} className={cn(inputCls, "h-11 pr-8")}>
                <option value="">— ไม่ระบุ —</option>
                {SERVICE_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {SERVICE_TYPE_LABEL[s]}
                  </option>
                ))}
              </FormSelect>
            </Field>
            {serviceType === "OTHER" && (
              <Field id="serviceTypeOther" label="ระบุ service type" required error={e.serviceTypeOther}>
                <input {...fieldProps("serviceTypeOther", e.serviceTypeOther)} defaultValue={p?.serviceTypeOther ?? ""} maxLength={200} placeholder="เช่น MPLS-TP, E1 over IP" className={cn(inputCls, "h-11")} />
              </Field>
            )}
          </>
        )}
        {radio !== "FREE" && (
          <Field id="note" label={inUse ? "หมายเหตุ" : "เหตุผล"} required={!inUse} error={e.note}>
            <textarea
              {...fieldProps("note", e.note)}
              defaultValue={p?.note ?? ""}
              rows={3}
              maxLength={500}
              placeholder={radio === "FAULTY" || radio === "RESERVED" ? PORT_REASON_HINT[radio] : undefined}
              className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")}
            />
          </Field>
        )}
        <p className="text-sm leading-relaxed text-ink-muted">
          “บริษัทใช้งาน” ผูกกับสัญญาของเส้นทางนี้ได้ — “ว่าง” จะล้างการใช้งาน port นี้ (ประวัติยังอยู่ใน audit log) · ชำรุด/จอง ต้องระบุเหตุผล
        </p>
        {!p && bindable.length > 0 && <ReservedPicker routeId={routeId} contracts={contracts} rows={bindable} onDone={onDone} />}
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending || clearing} className={buttonVariants({ size: "lg" })}>
          {pending || clearing ? "กำลังบันทึก…" : "บันทึกสถานะ"}
        </button>
      </div>
    </form>
  );
}

type BulkChoice = "FREE" | "PEA" | "FAULTY" | "RESERVE" | "OBSERVED";
const BULK_LABEL: Record<BulkChoice, string> = { FREE: "ว่าง", PEA: "กฟภ. ใช้งาน", FAULTY: "ชำรุด", RESERVE: "จอง", OBSERVED: "บริษัทใช้งาน" };

/**
 * กำหนดสถานะ/จอง/บันทึก "บริษัทใช้งาน" หลาย port พร้อมกัน (เหมือน BulkPanel ของ core หน้า Fiber)
 * ว่าง/กฟภ. ใช้งาน/ชำรุด = บันทึกทุก port ในครั้งเดียว (ผิดที่ port ใด = ไม่เปลี่ยนเลย); จอง/บริษัทใช้งาน = ใบจอง/บันทึกการใช้งานใบเดียวครอบทุก port (เฉพาะเมื่อทุก port ที่เลือกว่าง)
 */
function BulkPortPanel({
  routeId,
  device,
  numbers,
  byNo,
  customers,
  onDone,
}: {
  routeId: string;
  device: AssignDevice;
  numbers: number[];
  byNo: Map<number, DevicePort>;
  customers: { id: string; companyName: string }[];
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveRoutePorts.bind(null, routeId, device.id, numbers), {});
  const allFree = numbers.every((n) => !byNo.has(n));
  const options: BulkChoice[] = allFree ? ["PEA", "FAULTY", "RESERVE", "OBSERVED"] : ["FREE", "PEA", "FAULTY"];
  const [choice_, setChoice] = useState<BulkChoice | null>(null);
  const [serviceType, setServiceType] = useState<BandwidthServiceType | "">("");

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const e = state.errors ?? {};
  const list = `port ${numbers.join(", ")}`;
  const reserveMode = choice_ === "RESERVE" || choice_ === "OBSERVED";
  const info = (
    <p className="text-sm tabular-nums">
      เลือกแล้ว <span className="font-semibold text-primary">{numbers.length}</span> port <span className="text-ink-muted">· {list}</span>
    </p>
  );
  const picker = (
    <fieldset className="flex flex-col gap-2 border-t border-divider pt-5" aria-describedby={e.status ? "status-error" : undefined}>
      <legend className="float-left mb-2 w-full text-sm font-medium">กำหนดสถานะ</legend>
      <div className="grid grid-cols-2 gap-2">
        {options.map((s) => (
          <label key={s} className={choice}>
            <input type="radio" name="bulkStatus" value={s} checked={choice_ === s} onChange={() => setChoice(s)} className="accent-primary" />
            {BULK_LABEL[s]}
          </label>
        ))}
      </div>
      {e.status && (
        <p id="status-error" className="text-sm text-danger">
          {e.status}
        </p>
      )}
    </fieldset>
  );

  if (reserveMode) {
    const seen = choice_ === "OBSERVED";
    return (
      <ReservationForm
        action={seen ? createObservedPortUsage.bind(null, device.id) : createPortReservation.bind(null, device.id)}
        customers={customers}
        itemsText={seen ? `บันทึกว่า ${list} มีบริษัทใช้งานอยู่` : `จอง ${list}`}
        submitLabel={seen ? "บันทึกการใช้งาน" : `จอง ${numbers.length} port`}
        onDone={onDone}
        header={
          <>
            {info}
            {picker}
          </>
        }
        observed={seen}
        withFiles
      >
        <input type="hidden" name="ports" value={numbers.join(",")} />
        {/* บริษัทใช้งานที่บันทึกจากหน้าเส้นทาง = port ของเส้นทางนี้ (เหมือนแผง port เดียว) */}
        <input type="hidden" name="routeId" value={routeId} />
      </ReservationForm>
    );
  }

  const inUse = choice_ === "PEA";
  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        {info}
        <FormMessage message={state.message} />
        {picker}
        {choice_ && <input type="hidden" name="status" value={choice_ === "FREE" ? "FREE" : choice_ === "FAULTY" ? "FAULTY" : "IN_USE"} />}
        {inUse && <input type="hidden" name="ownerType" value="PEA" />}
        {inUse && (
          <>
            <Field id="ownerUnit" label="ผู้ใช้งาน" required hint="หน่วยงาน/ผู้รับผิดชอบ" error={e.ownerUnit}>
              <input {...fieldProps("ownerUnit", e.ownerUnit)} maxLength={200} placeholder="เช่น กฟจ.ตัวอย่าง แผนกสื่อสาร" className={cn(inputCls, "h-11")} />
            </Field>
            <Field id="ownerName" label="ระบบงาน" required error={e.ownerName}>
              <input {...fieldProps("ownerName", e.ownerName)} maxLength={200} placeholder="เช่น CSCS/SCPS, Teleprotection, AMI" className={cn(inputCls, "h-11")} />
            </Field>
            <Field id="serviceType" label="Service type" error={e.serviceType}>
              <FormSelect {...fieldProps("serviceType", e.serviceType)} value={serviceType} onChange={(x) => setServiceType(x.target.value as BandwidthServiceType | "")} className={cn(inputCls, "h-11 pr-8")}>
                <option value="">— ไม่ระบุ —</option>
                {SERVICE_TYPES.map((s) => (
                  <option key={s} value={s}>
                    {SERVICE_TYPE_LABEL[s]}
                  </option>
                ))}
              </FormSelect>
            </Field>
            {serviceType === "OTHER" && (
              <Field id="serviceTypeOther" label="ระบุ service type" required error={e.serviceTypeOther}>
                <input {...fieldProps("serviceTypeOther", e.serviceTypeOther)} maxLength={200} placeholder="เช่น MPLS-TP, E1 over IP" className={cn(inputCls, "h-11")} />
              </Field>
            )}
          </>
        )}
        {(inUse || choice_ === "FAULTY") && (
          <Field id="note" label={inUse ? "หมายเหตุ" : "เหตุผล"} required={!inUse} error={e.note}>
            <textarea {...fieldProps("note", e.note)} rows={3} maxLength={500} placeholder={choice_ === "FAULTY" ? PORT_REASON_HINT.FAULTY : undefined} className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
          </Field>
        )}
        <p className="text-sm leading-relaxed text-ink-muted">
          เปลี่ยนสถานะทุก port ที่เลือกพร้อมกัน — ถ้ามี port ใดเปลี่ยนไม่ได้ ระบบจะไม่เปลี่ยนเลย
          {allFree ? " · “จอง” และ “บริษัทใช้งาน” ใช้ได้เมื่อทุก port ที่เลือกว่าง" : " · ถ้าเลือก port ที่ไม่ว่างปนอยู่ “จอง” และ “บริษัทใช้งาน” จะไม่แสดง (กำหนดทีละ port ในแผงของ port นั้น)"}
        </p>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending || !choice_} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : `บันทึกสถานะ ${numbers.length} port`}
        </button>
      </div>
    </form>
  );
}

/**
 * "ใช้ port ที่จองไว้" — ผูก port ที่จองกับเส้นทางนี้ + สัญญาที่เลือก (การจองเป็น "ผูกสัญญาแล้ว")
 * การจองของบริษัทเดียวกับสัญญาที่เลือกขึ้นก่อนและเน้น; ของหน่วยงานอื่นเตือนแต่ยังผูกได้ (เช่น จองในนามหน่วยงานย่อย/ชื่อสะกดต่างกัน)
 */
function ReservedPicker({ routeId, contracts, rows, onDone }: { routeId: string; contracts: RouteContract[]; rows: ReservedPort[]; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string>();
  // ไม่เลือกสัญญาให้อัตโนมัติ (สัญญาเดียวก็ไม่) — port ที่จองอาจเป็นของบริษัทอื่น ผู้ใช้ต้องเลือกเองว่าจะผูกกับสัญญาไหน
  const [contractId, setContractId] = useState("");
  const customerId = contracts.find((k) => k.id === contractId)?.customerId;
  const sorted = [...rows].sort((a, b) => Number(!!customerId && b.customerId === customerId) - Number(!!customerId && a.customerId === customerId));
  const bind = (r: ReservedPort) =>
    start(async () => {
      const res = await bindReservedPort(routeId, r.deviceId, r.portNo, contractId);
      if (res.ok) onDone();
      else setMessage(res.message ?? Object.values(res.errors ?? {}).find(Boolean) ?? "ผูกไม่สำเร็จ — ลองใหม่อีกครั้ง");
    });

  return (
    <section aria-labelledby="reserved-title" className="flex flex-col gap-2 border-t border-divider pt-5">
      <h3 id="reserved-title" className="text-sm font-medium">
        ใช้ port ที่จองไว้
      </h3>
      <FormMessage message={message} />
      {!contracts.length ? (
        <p className="text-sm text-ink-muted">เส้นทางนี้ยังไม่มีสัญญา — ผูก port ที่จองไว้ได้เมื่อมีสัญญาที่ใช้เส้นทางนี้</p>
      ) : (
        <>
          <label htmlFor="reserved-contract" className="sr-only">
            สัญญาที่จะผูก
          </label>
          <FormSelect id="reserved-contract" value={contractId} onChange={(x) => setContractId(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
            <option value="">— เลือกสัญญาที่จะผูก —</option>
            {contracts.map((k) => (
              <option key={k.id} value={k.id}>
                {k.contractNo} · {k.companyName}
              </option>
            ))}
          </FormSelect>
          {!sorted.length && <p className="text-sm text-ink-muted">ไม่มี port ที่ กบข. ยืนยันการจองแล้วในอุปกรณ์ปลายเส้นทางนี้ (port ที่รอยืนยันผูกไม่ได้)</p>}
          <ul className="flex flex-col gap-2 empty:hidden">
            {sorted.map((r) => {
              const match = !!customerId && r.customerId === customerId;
              return (
                <li key={`${r.deviceId}-${r.portNo}`}>
                  <button
                    type="button"
                    disabled={pending || !contractId}
                    onClick={() => bind(r)}
                    className={cn(
                      "flex min-h-11 w-full flex-col gap-0.5 rounded-control border px-3.5 py-2.5 text-left text-sm outline-none transition-shadow hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                      match ? "border-brand-purple bg-brand-purple-soft" : "border-input bg-surface",
                    )}
                  >
                    <span className="font-medium break-words">
                      {r.siteName} · {r.deviceName} port {r.portNo}
                    </span>
                    <span className={cn("break-words", match ? "text-primary" : "text-ink-muted")}>
                      จองโดย {r.orgName}
                      {match && " · บริษัทของสัญญาที่เลือก"}
                    </span>
                    {contractId && !match && <span className="text-ink">ไม่ใช่บริษัทของสัญญาที่เลือก — ตรวจสอบให้แน่ใจก่อนผูก (ผูกได้)</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          {!contractId && sorted.length > 0 && <p className="text-sm text-ink-muted">เลือกสัญญาก่อน แล้วกดที่ port ที่จองไว้เพื่อผูก</p>}
        </>
      )}
    </section>
  );
}
