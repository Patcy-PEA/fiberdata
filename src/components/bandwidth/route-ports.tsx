"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition, type ReactNode } from "react";
import { clearPort, saveRoutePort, type FormState } from "@/app/(app)/bandwidth/actions";
import { bindReservedPort } from "@/app/(app)/reservations/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { BandwidthServiceType } from "@/generated/prisma/enums";
import type { AssignDevice, RouteContract, RouteEnd, RoutePort } from "@/lib/bandwidth/load-routes";
import { initialContractId } from "@/lib/bandwidth/port-form";
import { DEFAULT_PORTS, DEVICE_KIND_LABEL, NEW_DEVICE_PREFIX, PORT_OWNER_LABEL, SERVICE_TYPE_LABEL, SERVICE_TYPES } from "@/lib/bandwidth/standard";
import { formatDateTimeBE } from "@/lib/format";
import type { ReservedPort } from "@/lib/reservations/load";
import { cn } from "@/lib/utils";
import { PORT_CELL, PORT_DOT } from "./port-tone";

const card = "rounded-card border border-border bg-card shadow-card";
const choice =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-input bg-surface px-3 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";
const serviceText = (p: RoutePort) => (p.serviceType ? (p.serviceType === "OTHER" ? (p.serviceTypeOther ?? "อื่น ๆ") : SERVICE_TYPE_LABEL[p.serviceType]) : null);

/**
 * ตาราง port ของอุปกรณ์ (แบบเดียวกับตาราง core ของ Fiber) ในหน้าเส้นทาง:
 * ช่องเข้ม = เส้นทางนี้ใช้, ช่องม่วงอ่อน = ผู้ใช้อื่น, ช่องว่าง = ยังว่าง — กดช่องว่างเพื่อกำหนดให้เส้นทางนี้ กดช่องของเส้นทางนี้เพื่อแก้ไข/ลบ
 * อุปกรณ์ที่เลือกได้ = อุปกรณ์ที่ปลายเส้นทางที่ผูกสถานที่แล้ว; ถ้าไม่มีปลายผูกเลยแสดงอุปกรณ์ทั้งหมด (ไม่ให้ตัน)
 */
export function RoutePorts({
  routeId,
  ends,
  ports,
  devices: all,
  contracts,
  reserved,
  canEdit,
}: {
  routeId: string;
  ends: RouteEnd[];
  ports: RoutePort[];
  devices: AssignDevice[];
  contracts: RouteContract[];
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
    ? [{ id: `${NEW_DEVICE_PREFIX}${defaultEnd.siteId}`, name: "OT Switch", kind: "ACCESS_SWITCH" as const, siteId: defaultEnd.siteId!, siteName: defaultEnd.name, portCount: DEFAULT_PORTS.ACCESS_SWITCH, ports: [], role: defaultEnd.role as string }]
    : real;
  const first = devices.find((d) => d.id === ports[0]?.deviceId) ?? devices.find((d) => d.kind === "ACCESS_SWITCH") ?? devices[0];
  const [deviceId, setDeviceId] = useState(first?.id ?? "");
  const [openNo, setOpenNo] = useState<number | null>(null);
  // อุปกรณ์ที่เลือกหายไปหลังบันทึก (อุปกรณ์เริ่มต้นกลายเป็นของจริง) → กลับไปตัวแรก
  const device = devices.find((d) => d.id === deviceId) ?? first;
  const isNewDevice = !!device?.id.startsWith(NEW_DEVICE_PREFIX);
  const mine = new Map(ports.filter((p) => p.deviceId === device?.id).map((p) => [p.portNo, p]));
  const others = new Map((device?.ports ?? []).filter((p) => !mine.has(p.portNo)).map((p) => [p.portNo, p]));
  const held = new Map(reserved.filter((r) => r.deviceId === deviceId).map((r) => [r.portNo, r]));
  const cells = device ? Array.from({ length: device.portCount }, (_, i) => i + 1) : [];
  const free = cells.length - mine.size - others.size;
  const legend = [
    ["CUSTOMER", "เส้นทางนี้", mine.size],
    ["OTHER", "ผู้ใช้อื่น", others.size - held.size],
    ["RESERVED", "จอง", held.size],
    ["FREE", "ว่าง", free],
  ] as const;
  const mineOpen = openNo ? mine.get(openNo) : undefined;
  const otherOpen = openNo ? others.get(openNo) : undefined;
  const heldOpen = openNo ? held.get(openNo) : undefined;
  // ผูก port ที่จองได้เฉพาะอุปกรณ์ที่ปลายเส้นทาง (devices) — server ตรวจซ้ำ
  const bindable = reserved.filter((r) => devices.some((d) => d.id === r.deviceId));

  return (
    <section aria-labelledby="ports-title" className={cn(card, "min-w-0 px-5 py-5 sm:px-6")}>
      <h2 id="ports-title" className="text-lg font-semibold">
        port บนอุปกรณ์
      </h2>
      <p className="mb-4 text-sm text-ink-muted">
        {!device ? "ยังไม่มีอุปกรณ์" : canEdit ? "กด port ว่างเพื่อกำหนดให้เส้นทางนี้ · กด port ของเส้นทางนี้เพื่อแก้ไขหรือลบ" : "กด port เพื่อดูผู้ใช้งาน"}
      </p>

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
              {legend.map(([k, label, n]) => (
                <li key={k} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={cn("size-3 rounded-[4px]", PORT_DOT[k])} />
                  {label} <span className="font-semibold text-ink tabular-nums">{n}</span>
                </li>
              ))}
            </ul>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(56px,1fr))] gap-2" aria-label={`port ทั้ง ${device.portCount} port`}>
            {cells.map((n) => {
              const m = mine.get(n);
              const o = others.get(n);
              const h = !m ? held.get(n) : undefined;
              const tone = PORT_CELL[m ? "CUSTOMER" : h ? "RESERVED" : o ? "OTHER" : "FREE"];
              const label = m ? `port ${n} — เส้นทางนี้ (${m.owner})` : h ? `port ${n} — จอง: ${h.orgName}` : o ? `port ${n} — ${o.owner}${o.contractNo ? ` (${o.contractNo})` : ""}` : `port ${n} — ว่าง`;
              return (
                <li key={n}>
                  <button
                    type="button"
                    onClick={() => setOpenNo(n)}
                    aria-label={label}
                    title={label}
                    disabled={!canEdit && !m && !o}
                    className={cn("flex h-14 w-full items-center justify-center rounded-control border text-base font-semibold tabular-nums outline-none transition-shadow hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", tone)}
                  >
                    {n}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {ports.length > 0 && (
        <div className="mt-5 border-t border-divider pt-4">
          <p className="mb-2 text-sm font-medium">port ที่เส้นทางนี้ใช้ ({ports.length})</p>
          <ul className="flex flex-col gap-1 text-sm">
            {ports.map((p) => {
              const extra = [p.owner, serviceText(p), p.note].filter(Boolean).join(" · ");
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

      <SidePanel open={openNo !== null && !!device} onClose={() => setOpenNo(null)} eyebrow={device ? `${device.siteName} · ${device.name}` : undefined} title={openNo ? `port ${openNo}` : "port"}>
        {openNo && device && otherOpen && (
          <div className="flex flex-1 flex-col">
            <div className="flex flex-col gap-2 px-6 py-5">
              <p className="text-sm text-ink-muted">{heldOpen ? "port นี้จองไว้ให้" : "port นี้มีผู้ใช้งานอื่น"}</p>
              <p className="font-medium break-words">{heldOpen ? heldOpen.orgName : otherOpen.owner}</p>
              {otherOpen.contractNo && <p className="text-sm text-ink-muted">สัญญา {otherOpen.contractNo}</p>}
              {otherOpen.routeId && (
                <Link href={`/bandwidth/routes/${otherOpen.routeId}`} className="w-fit text-sm font-medium text-primary underline-offset-4 hover:underline">
                  ดูเส้นทางของ port นี้
                </Link>
              )}
              <Link href={`/bandwidth/devices/${device.id}`} className="mt-2 w-fit text-sm font-medium text-primary underline-offset-4 hover:underline">
                จัดการที่หน้าอุปกรณ์
              </Link>
              {heldOpen && canEdit && <ReservedPicker routeId={routeId} contracts={contracts} rows={devices.some((d) => d.id === heldOpen.deviceId) ? [heldOpen] : []} onDone={() => setOpenNo(null)} />}
            </div>
            <div className={cn(panelFooter, "mt-auto")}>
              <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
            </div>
          </div>
        )}
        {openNo && device && !otherOpen && (
          <PortForm key={`${device.id}-${openNo}`} routeId={routeId} device={device} portNo={openNo} port={mineOpen ?? null} contracts={contracts} canEdit={canEdit} onDone={() => setOpenNo(null)} reserved={!mineOpen && canEdit ? <ReservedPicker routeId={routeId} contracts={contracts} rows={bindable} onDone={() => setOpenNo(null)} /> : null} />
        )}
      </SidePanel>
    </section>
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

function PortForm({
  routeId,
  device,
  portNo,
  port: p,
  contracts,
  canEdit,
  onDone,
  reserved,
}: {
  routeId: string;
  device: AssignDevice;
  portNo: number;
  port: RoutePort | null;
  contracts: RouteContract[];
  canEdit: boolean;
  onDone: () => void;
  /** ส่วน "ใช้ port ที่จองไว้" (เฉพาะตอนเพิ่ม port) */
  reserved?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveRoutePort.bind(null, routeId, !p), {});
  const e = state.errors ?? {};
  const [serviceType, setServiceType] = useState<BandwidthServiceType | "">(p?.serviceType ?? "");
  // สัญญาเดียว → เลือกให้ตอนเพิ่มใหม่; แก้ไข → ตามที่ port ใช้อยู่
  const [contractId, setContractId] = useState(initialContractId(p, contracts));
  const [owner, setOwner] = useState<"PEA" | "OTHER">(p?.ownerType === "PEA" ? "PEA" : "OTHER");

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  if (!canEdit) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex flex-col gap-2 px-6 py-5">
          <p className="text-sm text-ink-muted">{p ? "เส้นทางนี้ใช้ port นี้" : "port ว่าง"}</p>
          {p && <p className="font-medium break-words">{p.owner}</p>}
          {p?.contractNo && <p className="text-sm text-ink-muted">สัญญา {p.contractNo}</p>}
          {p && <p>{[serviceText(p), p.note].filter(Boolean).join(" · ") || "ไม่ระบุ service type"}</p>}
        </div>
        <div className={cn(panelFooter, "mt-auto")}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
        </div>
      </div>
    );
  }

  // ปุ่มท้ายแผงอยู่นอก <form> (ผูกด้วย form=...) — ConfirmDelete เป็นฟอร์มใน portal แต่ event ของ React ลอยขึ้นไปหา <form> ที่ครอบอยู่ ถ้าซ้อนกันการกด "ยืนยันลบ" จะกลายเป็นบันทึกฟอร์มแทน
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form id="route-port-form" onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <div className="flex flex-col gap-5 px-6 py-5 [&>*]:shrink-0">
          <FormMessage message={state.message} />
          <input type="hidden" name="deviceId" value={device.id} />
          <input type="hidden" name="portNo" value={portNo} />
          <p className="text-sm text-ink-muted">{p ? "แก้ไขการใช้งาน port นี้ของเส้นทาง" : "กำหนด port นี้ให้เส้นทางนี้"}</p>
          {e.portNo && <p className="text-sm text-danger">{e.portNo}</p>}
          {e.routeId && <p className="text-sm text-danger">{e.routeId}</p>}
          {contractId && (e.ownerType || e.ownerCustomerId) && <p className="text-sm text-danger">{e.ownerType ?? e.ownerCustomerId}</p>}

          {contracts.length > 0 && (
            <Field id="contractId" label="สัญญา" hint="ผู้ใช้งาน = คู่สัญญาของสัญญาที่เลือก · ไม่เลือก = port ของ กฟภ./อื่น ๆ" error={e.contractId}>
              <select {...fieldProps("contractId", e.contractId)} value={contractId} onChange={(x) => setContractId(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
                <option value="">— ไม่ผูกสัญญา (กฟภ./อื่น ๆ) —</option>
                {contracts.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.contractNo} · {k.companyName}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {!contractId && (
            <>
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-2 text-sm font-medium">
                  ผู้ใช้งาน <span className="text-danger" aria-hidden="true">*</span>
                </legend>
                <div className="grid grid-cols-2 gap-2">
                  {(["PEA", "OTHER"] as const).map((o) => (
                    <label key={o} className={choice}>
                      <input type="radio" name="ownerType" value={o} checked={owner === o} onChange={() => setOwner(o)} className="accent-primary" />
                      {PORT_OWNER_LABEL[o]}
                    </label>
                  ))}
                </div>
                {e.ownerType && <p className="text-sm text-danger">{e.ownerType}</p>}
              </fieldset>
              <Field id="ownerName" label={owner === "PEA" ? "ระบบงาน" : "ผู้ใช้งาน"} required error={e.ownerName}>
                <input
                  {...fieldProps("ownerName", e.ownerName)}
                  key={owner}
                  defaultValue={p && (p.ownerType === owner || p.ownerType === "CUSTOMER") ? p.owner : ""}
                  maxLength={200}
                  placeholder={owner === "PEA" ? "เช่น CSCS/SCPS, Teleprotection, AMI" : "ชื่อหน่วยงาน/บริษัทที่ใช้ port นี้"}
                  className={cn(inputCls, "h-11")}
                />
              </Field>
            </>
          )}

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
          {p && (
            <p className="text-sm text-ink-subtle">
              แก้ไขล่าสุด {formatDateTimeBE(p.updatedAt)} · {p.updatedBy}
            </p>
          )}
          {reserved}
        </div>
      </form>
      <div className={cn(panelFooter, "mt-auto")}>
        {p && (
          <ConfirmDelete
            action={async () => {
              const r = await clearPort(device.id, portNo);
              if (r.ok) onDone();
              return r;
            }}
            title={`ลบ port ${portNo} ออกจากเส้นทางนี้?`}
            description="port จะกลับเป็นว่าง — ประวัติการแก้ไขยังอยู่ใน audit log"
            trigger="ลบ"
            triggerClassName={buttonVariants({ variant: "outline", size: "lg" })}
          />
        )}
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" form="route-port-form" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </div>
  );
}
