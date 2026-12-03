"use client";

import { Clock3 } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { clearPort, saveRoutePort, type FormState } from "@/app/(app)/bandwidth/actions";
import { bindReservedPort, createObservedPortUsage, createPortReservation } from "@/app/(app)/reservations/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { BandwidthServiceType } from "@/generated/prisma/enums";
import type { AssignDevice, RouteContract, RouteEnd, RoutePort } from "@/lib/bandwidth/load-routes";
import { ReservationForm } from "@/components/reservations/reservation-form";
import { heldByReservation, PORT_REASON_HINT, PORT_STATE_LABEL, portState, SETTABLE_PORT_STATES, type PortState, type SettablePortState } from "@/lib/bandwidth/port-state";
import { DEFAULT_PORTS, DEVICE_KIND_LABEL, NEW_DEVICE_PREFIX, SERVICE_TYPE_LABEL, SERVICE_TYPES } from "@/lib/bandwidth/standard";
import { formatDateTimeBE } from "@/lib/format";
import type { ReservedPort } from "@/lib/reservations/load";
import { cn } from "@/lib/utils";
import { PORT_CELL, PORT_DOT } from "./port-tone";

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
 * ช่องเข้ม = เส้นทางนี้ใช้, ช่องม่วงอ่อน = ผู้ใช้อื่น, ช่องแดง = ชำรุด, ช่องม่วงเส้นประ = จอง, ช่องว่าง = ยังว่าง — กดช่องเพื่อดูรายละเอียด/กำหนดสถานะ
 * อุปกรณ์ที่เลือกได้ = อุปกรณ์ที่ปลายเส้นทางที่ผูกสถานที่แล้ว; ถ้าไม่มีปลายผูกเลยแสดงอุปกรณ์ทั้งหมด (ไม่ให้ตัน)
 */
export function RoutePorts({
  routeId,
  ends,
  ports,
  devices: all,
  contracts,
  reserved,
  customers,
  canEdit,
}: {
  routeId: string;
  ends: RouteEnd[];
  ports: RoutePort[];
  devices: AssignDevice[];
  contracts: RouteContract[];
  /** คู่สัญญาทั้งหมด — ใช้ในฟอร์มใบจอง (เลือกบริษัทผู้ขอ) */
  customers: { id: string; companyName: string }[];
  /** port ที่ กบข. ยืนยันการจองแล้วและยังไม่ผูกสัญญา (ทุกอุปกรณ์) — port ที่รอยืนยันผูกไม่ได้ */
  reserved: ReservedPort[];
  canEdit: boolean;
}) {
  const linked = ends.some((e) => e.siteId);
  const real = (
    linked
      ? [
          ...ends.flatMap((e) => (e.siteId ? all.filter((d) => d.siteId === e.siteId).map((d) => ({ ...d, role: e.role as string })) : [])),
          // อุปกรณ์ที่ไม่ได้อยู่ที่ปลายเส้นทางแต่มี port ของเส้นทางนี้อยู่ (เช่น ผูกมือภายหลัง) ต้องเลือกดูได้
          ...all.filter((d) => ports.some((p) => p.deviceId === d.id)).map((d) => ({ ...d, role: "" })),
        ]
      : all.map((d) => ({ ...d, role: "" }))
  ).filter((d, i, a) => a.findIndex((x) => x.id === d.id) === i);
  // ยังไม่มีอุปกรณ์แต่เส้นทางมีสัญญาใช้ (ลูกค้าต่อที่ OT Switch) → แสดง Access Switch 48 port เริ่มต้นให้กำหนดได้เลย; ระบบสร้างอุปกรณ์จริงตอนบันทึก port แรก
  const defaultEnd = canEdit && contracts.length > 0 && real.length === 0 ? ends.find((e) => e.siteId) : undefined;
  const devices = defaultEnd
    ? [{ id: `${NEW_DEVICE_PREFIX}${defaultEnd.siteId}`, name: "OT Switch", kind: "ACCESS_SWITCH" as const, siteId: defaultEnd.siteId!, siteName: defaultEnd.name, portCount: DEFAULT_PORTS.ACCESS_SWITCH, ports: [] as DevicePort[], role: defaultEnd.role as string }]
    : real;
  const first = devices.find((d) => d.id === ports[0]?.deviceId) ?? devices.find((d) => d.kind === "ACCESS_SWITCH") ?? devices[0];
  const [deviceId, setDeviceId] = useState(first?.id ?? "");
  const [openNo, setOpenNo] = useState<number | null>(null);
  // กด "ระบุ port" ของสัญญา → แผงเลือก port ว่างจากตาราง (เลือกได้หลาย port ตามจำนวนวงจรที่ยังขาด) → บันทึก (ผู้ใช้งานมาจากสัญญา จึงไม่ต้องกรอกอะไรอีก)
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [pickErr, setPickErr] = useState("");
  const [saving, startSaving] = useTransition();
  const closePick = () => {
    setPickFor(null);
    setPicked([]);
    setPickErr("");
  };
  // บันทึกทีละ port (แต่ละ port เป็น transaction + audit log ของตัวเอง); พลาดตัวไหนหยุดและแสดงข้อผิดพลาด ตัวที่บันทึกแล้วคงอยู่ (เอาออกจากรายการที่เลือก)
  const assignAll = (contractId: string, deviceId: string, nos: number[]) =>
    startSaving(async () => {
      const done: number[] = [];
      for (const portNo of nos) {
        const fd = new FormData();
        fd.set("deviceId", deviceId);
        fd.set("portNo", String(portNo));
        fd.set("contractId", contractId);
        const r = await saveRoutePort(routeId, true, {}, fd);
        if (!r.ok) {
          setPicked((cur) => cur.filter((n) => !done.includes(n)));
          setPickErr(`port ${portNo}: ${r.message ?? Object.values(r.errors ?? {})[0] ?? "บันทึกไม่สำเร็จ"}${done.length ? ` (บันทึกแล้ว ${done.length} port)` : ""}`);
          return;
        }
        done.push(portNo);
      }
      closePick();
    });
  // อุปกรณ์ที่เลือกหายไปหลังบันทึก (อุปกรณ์เริ่มต้นกลายเป็นของจริง) → กลับไปตัวแรก
  const device = devices.find((d) => d.id === deviceId) ?? first;
  const isNewDevice = !!device?.id.startsWith(NEW_DEVICE_PREFIX);
  const byNo = new Map((device?.ports ?? []).map((p) => [p.portNo, p]));
  const cells = device ? Array.from({ length: device.portCount }, (_, i) => i + 1) : [];
  /** สถานะที่แสดงในตาราง: port ในใช้งานของเส้นทางนี้ = เข้ม, ของคนอื่น = ม่วงอ่อน, ชำรุด/จอง ตามสถานะ */
  const stateOf = (n: number): PortState => {
    const p = byNo.get(n);
    if (!p) return "FREE";
    const s = portState(p); // ชำรุด / จอง (ตั้งจากแผง หรือการจอง reservationId ถือไว้ที่ยังไม่ผูกสัญญา)
    if (s === "FAULTY" || s === "RESERVED" || s === "PEA") return s;
    return p.routeId === routeId ? "CUSTOMER" : "OTHER";
  };
  // port ที่การจองถือไว้ของอุปกรณ์ที่เลือก (ชื่อหน่วยงานที่จอง) + ที่ผูกได้ = อุปกรณ์ที่ปลายเส้นทาง (server ตรวจซ้ำ)
  const held = new Map(reserved.filter((r) => r.deviceId === device?.id).map((r) => [r.portNo, r]));
  const bindable = reserved.filter((r) => devices.some((d) => d.id === r.deviceId));
  const count = (s: PortState) => cells.filter((n) => stateOf(n) === s).length;
  const legend = [
    ["CUSTOMER", "เส้นทางนี้"],
    ["OTHER", "ผู้ใช้อื่น"],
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
  /** จำนวน port ที่สัญญานี้ยังขาด = เลือกได้ไม่เกินนี้ (1 วงจร = 1 port) */
  const left = picking ? Math.max(1, need(picking) - given(picking)) : 0;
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
            <select id="device" value={device.id} onChange={(e) => setDeviceId(e.target.value)} className={cn(inputCls, "h-10 w-auto max-w-full pr-8 text-sm")}>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.role ? `${d.role}: ` : ""}
                  {d.siteName} · {d.name} ({DEVICE_KIND_LABEL[d.kind]})
                </option>
              ))}
            </select>
            {isNewDevice ? (
              <span className="text-sm text-ink-muted">ยังไม่มีอุปกรณ์ — กำหนด port แรกแล้วระบบสร้าง Access Switch 48 port ที่ {device.siteName} ให้</span>
            ) : (
              <Link href={`/bandwidth/devices/${device.id}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
                ดูอุปกรณ์นี้
              </Link>
            )}
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
              {legend
                .filter(([k]) => count(k) > 0 || k === "CUSTOMER" || k === "FREE")
                .map(([k, label]) => (
                  <li key={k} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className={cn("size-3 rounded-[4px]", PORT_DOT[k])} />
                    {label} <span className="font-semibold text-ink tabular-nums">{count(k)}</span>
                  </li>
                ))}
            </ul>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2" aria-label={`port ทั้ง ${device.portCount} port`}>
            {cells.map((n) => {
              const p = byNo.get(n);
              const label = held.has(n) ? `port ${n} — จอง: ${held.get(n)!.orgName}` : p ? `port ${n} — ${ownerLabel(p)}${p.contractNo ? ` (${p.contractNo})` : ""}` : `port ${n} — ว่าง`;
              return (
                <li key={n}>
                  <button
                    type="button"
                    onClick={() => setOpenNo(n)}
                    aria-label={label}
                    title={label}
                    disabled={!canEdit && !p}
                    className={cn("flex h-14 w-full items-center justify-center rounded-control border text-base font-semibold tabular-nums outline-none transition-shadow hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", PORT_CELL[stateOf(n)])}
                  >
                    {n}
                  </button>
                </li>
              );
            })}
          </ul>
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
                    onClick={() => {
                      setPicked([]);
                      setPickErr("");
                      setPickFor(k.id);
                    }}
                    className={cn(buttonVariants({ variant: "outline" }), "shrink-0")}>
                    ระบุ port
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {ports.length > 0 && (
        <div className="mt-5 border-t border-divider pt-4">
          <p className="mb-2 text-sm font-medium">port ที่เส้นทางนี้ใช้ ({ports.length})</p>
          <ul className="flex flex-col gap-1 text-sm">
            {ports.map((p) => {
              const extra = [p.status === "IN_USE" ? p.owner : PORT_STATE_LABEL[portState(p)], serviceText(p), p.note].filter(Boolean).join(" · ");
              return (
                <li key={`${p.deviceId}-${p.portNo}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setDeviceId(p.deviceId);
                      setOpenNo(p.portNo);
                    }}
                    className="text-left break-words text-primary underline-offset-4 hover:underline"
                  >
                    {p.siteName} · {p.deviceName} port {p.portNo}
                  </button>
                  {extra && <span className="text-ink-muted"> — {extra}</span>}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      <SidePanel open={!!picking && !!device} onClose={closePick} eyebrow={picking ? `${picking.companyName} · ${picking.contractNo}` : undefined} title="ระบุ port">
        {picking && device && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
              <p className="text-sm text-ink-muted">
                เลือก port ว่างบน {device.siteName} · {device.name} ที่สัญญานี้ใช้ — เลือกได้หลาย port (สัญญานี้ยังขาด {left} port: 1 วงจร = 1 port) แล้วกดบันทึก · แก้ service type/หมายเหตุภายหลังได้ที่ช่อง port · เปลี่ยนอุปกรณ์ได้ที่ช่องเลือกอุปกรณ์ด้านนอก
              </p>
              <p className="text-sm font-medium tabular-nums">
                เลือกแล้ว {picked.length} จาก {left} port{picked.length ? ` (${[...picked].sort((a, b) => a - b).join(", ")})` : ""}
              </p>
              {pickErr && (
                <p role="alert" className="text-sm text-danger">
                  {pickErr}
                </p>
              )}
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-2" aria-label="เลือก port">
                {cells.map((n) => {
                  const taken = byNo.has(n);
                  const on = picked.includes(n);
                  return (
                    <li key={n}>
                      <button
                        type="button"
                        disabled={taken || saving || (!on && picked.length >= left)}
                        aria-pressed={on}
                        onClick={() => setPicked((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]))}
                        aria-label={taken ? `port ${n} — ไม่ว่าง` : `port ${n} — ${on ? "เลือกอยู่" : "ว่าง"}`}
                        className={cn(
                          "flex h-12 w-full items-center justify-center rounded-control border text-base font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          on ? "border-primary bg-primary text-white ring-2 ring-primary/30" : PORT_CELL[stateOf(n)],
                          (taken || (!on && picked.length >= left)) && "opacity-50",
                        )}
                      >
                        {n}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
            <div className={cn(panelFooter, "mt-auto")}>
              <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
              <button type="button" disabled={saving || picked.length === 0} onClick={() => assignAll(picking.id, device.id, [...picked].sort((a, b) => a - b))} className={buttonVariants({ size: "lg" })}>
                {saving ? "กำลังบันทึก…" : picked.length ? `บันทึก ${picked.length} port` : "บันทึก"}
              </button>
            </div>
          </div>
        )}
      </SidePanel>

      <SidePanel open={openNo !== null && !!device} onClose={() => setOpenNo(null)} eyebrow="รายละเอียด port" title={openNo ? `port ${openNo}` : "port"}>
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
            bindable={bindable}
            onDone={() => setOpenNo(null)}
          />
        )}
      </SidePanel>
    </section>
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
              ดูเส้นทางของ port นี้
            </Link>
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
          <p className="text-sm text-ink-muted">port นี้จองไว้ให้ {held.orgName}</p>
          {canEdit && <ReservedPicker routeId={routeId} contracts={contracts} rows={bindable.some((r) => r.deviceId === held.deviceId && r.portNo === held.portNo) ? [held] : []} onDone={onDone} />}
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
              {heldByReservation(p) ? "port นี้อยู่ในใบจองที่รอเชื่อมต่อใช้งาน — จัดการที่หน้าการจอง ผูกเข้าสัญญาได้หลังยืนยัน" : "port นี้ใช้งานตามเส้นทางอื่น — เปลี่ยนสถานะได้ที่หน้าเส้นทางนั้น"}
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
  const virtualDevice = device.id.startsWith(NEW_DEVICE_PREFIX);
  const choices = (
    <fieldset className="flex flex-col gap-2 border-t border-divider pt-5" aria-describedby={e.status ? "status-error" : undefined}>
      <legend className="float-left mb-2 w-full text-sm font-medium">กำหนดสถานะ</legend>
      <div className="grid grid-cols-2 gap-2">
        {SETTABLE_PORT_STATES.filter((s) => s !== "RESERVED" || !p || p.status === "RESERVED").map((s) => {
          const noReserve = (s === "RESERVED" || s === "CUSTOMER") && !p && virtualDevice;
          return (
            <label key={s} className={cn(choice, noReserve && "cursor-not-allowed opacity-50")} title={noReserve ? "ต้องมีอุปกรณ์จริงก่อน — กด “ระบุ port” ในกล่องรอระบุ port หรือ “เพิ่มอุปกรณ์”" : undefined}>
              <input type="radio" name="radio" value={s} checked={radio === s} disabled={noReserve} onChange={() => setRadio(s)} className="accent-primary" />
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

  // port ว่าง + เลือก "จอง" → ฟอร์มใบจองจริง (ผู้ขอ/หน่วยงาน/เหตุผล + แนบเอกสาร) ขึ้นในแผงการจอง รอเชื่อมต่อใช้งาน แล้วผูกสัญญา;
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
              <Field id="contractId" label="สัญญา" hint="ผู้ใช้งาน = คู่สัญญาของสัญญาที่เลือก · ไม่เลือก = หน่วยงานอื่นที่ใช้อยู่ (กรอกชื่อ)" error={e.contractId}>
                <select {...fieldProps("contractId", e.contractId)} value={contractId} onChange={(x) => setContractId(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
                  <option value="">— ไม่ผูกสัญญา (กรอกชื่อ) —</option>
                  {contracts.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.contractNo} · {k.companyName}
                    </option>
                  ))}
                </select>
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

/**
 * "ใช้ port ที่จองไว้" — ผูก port ที่จองกับเส้นทางนี้ + สัญญาที่เลือก (การจองเป็น "ผูกสัญญาแล้ว")
 * การจองของคู่สัญญาเดียวกับสัญญาที่เลือกขึ้นก่อนและเน้น; ของหน่วยงานอื่นเตือนแต่ยังผูกได้ (เช่น จองในนามหน่วยงานย่อย/ชื่อสะกดต่างกัน)
 */
function ReservedPicker({ routeId, contracts, rows, onDone }: { routeId: string; contracts: RouteContract[]; rows: ReservedPort[]; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string>();
  // สัญญาเดียว → เลือกให้; หลายสัญญา → ให้ผู้ใช้เลือก
  const [contractId, setContractId] = useState(contracts.length === 1 ? contracts[0].id : "");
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
          <select id="reserved-contract" value={contractId} onChange={(x) => setContractId(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
            <option value="">— เลือกสัญญาที่จะผูก —</option>
            {contracts.map((k) => (
              <option key={k.id} value={k.id}>
                {k.contractNo} · {k.companyName}
              </option>
            ))}
          </select>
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
                      {match && " · คู่สัญญาของสัญญาที่เลือก"}
                    </span>
                    {contractId && !match && <span className="text-ink">ไม่ใช่คู่สัญญาของสัญญาที่เลือก — ตรวจสอบให้แน่ใจก่อนผูก (ผูกได้)</span>}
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
