"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useTransition, type ReactNode } from "react";
import { clearPort, saveCircuitPort, type FormState } from "@/app/(app)/bandwidth/actions";
import { bindReservedPort } from "@/app/(app)/reservations/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { BandwidthServiceType } from "@/generated/prisma/enums";
import type { AssignDevice, CircuitEnd, CircuitPort } from "@/lib/bandwidth/load-circuits";
import { DEVICE_KIND_LABEL, SERVICE_TYPE_LABEL, SERVICE_TYPES } from "@/lib/bandwidth/standard";
import { formatDateTimeBE } from "@/lib/format";
import type { ReservedPort } from "@/lib/reservations/load";
import { cn } from "@/lib/utils";
import { PORT_CELL, PORT_DOT } from "./port-tone";

const card = "rounded-card border border-border bg-card shadow-card";
const serviceText = (p: CircuitPort) => (p.serviceType ? (p.serviceType === "OTHER" ? (p.serviceTypeOther ?? "อื่น ๆ") : SERVICE_TYPE_LABEL[p.serviceType]) : null);

/**
 * ตาราง port ของอุปกรณ์ (แบบเดียวกับตาราง core ของ Fiber) ในหน้าวงจร:
 * ช่องเข้ม = วงจรนี้ใช้, ช่องม่วงอ่อน = ผู้ใช้อื่น, ช่องว่าง = ยังว่าง — กดช่องว่างเพื่อกำหนดให้วงจรนี้ กดช่องของวงจรนี้เพื่อแก้ไข/ลบ
 * อุปกรณ์เริ่มต้น: ที่วงจรนี้ใช้อยู่ → Access Switch ที่จุดของวงจร → Access Switch ตัวแรก (วงจรของคู่สัญญาใช้ Access Switch เป็นหลัก)
 */
export function CircuitPorts({
  lineId,
  customerId,
  ends,
  ports,
  devices: all,
  reserved,
  canEdit,
}: {
  lineId: string;
  /** คู่สัญญาของวงจร — การจองของหน่วยงานนี้ขึ้นก่อนและเน้น */
  customerId: string;
  ends: CircuitEnd[];
  ports: CircuitPort[];
  devices: AssignDevice[];
  /** port ที่จองไว้และยังไม่ผูกสัญญา (ทุกอุปกรณ์) */
  reserved: ReservedPort[];
  canEdit: boolean;
}) {
  // อุปกรณ์ที่อยู่ที่ปลายของวงจรนี้เท่านั้น เรียงต้นทางก่อนปลายทาง
  const devices = ends
    .flatMap((e) => (e.siteId ? all.filter((d) => d.siteId === e.siteId).map((d) => ({ ...d, role: e.role })) : []))
    .filter((d, i, a) => a.findIndex((x) => x.id === d.id) === i);
  const first = devices.find((d) => d.id === ports[0]?.deviceId) ?? devices.find((d) => d.kind === "ACCESS_SWITCH") ?? devices[0];
  const [deviceId, setDeviceId] = useState(first?.id ?? "");
  const [openNo, setOpenNo] = useState<number | null>(null);
  const device = devices.find((d) => d.id === deviceId);
  const mine = new Map(ports.filter((p) => p.deviceId === deviceId).map((p) => [p.portNo, p]));
  const others = new Map((device?.ports ?? []).filter((p) => !mine.has(p.portNo)).map((p) => [p.portNo, p]));
  const held = new Map(reserved.filter((r) => r.deviceId === deviceId).map((r) => [r.portNo, r]));
  const cells = device ? Array.from({ length: device.portCount }, (_, i) => i + 1) : [];
  const free = cells.length - mine.size - others.size;
  const legend = [
    ["CUSTOMER", "วงจรนี้", mine.size],
    ["OTHER", "ผู้ใช้อื่น", others.size - held.size],
    ["RESERVED", "จอง", held.size],
    ["FREE", "ว่าง", free],
  ] as const;
  const mineOpen = openNo ? mine.get(openNo) : undefined;
  const otherOpen = openNo ? others.get(openNo) : undefined;
  const heldOpen = openNo ? held.get(openNo) : undefined;

  return (
    <section aria-labelledby="ports-title" className={cn(card, "min-w-0 px-5 py-5 sm:px-6")}>
      <h2 id="ports-title" className="text-lg font-semibold">
        port บนอุปกรณ์
      </h2>
      <p className="mb-4 text-sm text-ink-muted">
        {!device ? "ยังไม่มีอุปกรณ์ที่ปลายของวงจรนี้" : canEdit ? "กด port ว่างเพื่อกำหนดให้วงจรนี้ · กด port ของวงจรนี้เพื่อแก้ไขหรือลบ" : "กด port เพื่อดูผู้ใช้งาน"}
      </p>

      {!device ? (
        <p className="rounded-control border border-dashed border-border px-4 py-8 text-center text-sm text-ink-muted">
          {canEdit ? "กด “เพิ่มอุปกรณ์” ด้านบนก่อน (เลือกติดตั้งที่ต้นทางหรือปลายทาง · ค่าเริ่มต้น Access Switch 48 port) แล้วจึงกำหนด port ให้วงจรนี้" : "ยังไม่มีอุปกรณ์ที่ใช้วงจรนี้"}
        </p>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <label htmlFor="device" className="sr-only">
              อุปกรณ์
            </label>
            <select id="device" value={deviceId} onChange={(e) => setDeviceId(e.target.value)} className={cn(inputCls, "h-10 w-auto max-w-full pr-8 text-sm")}>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.role}: {d.siteName} · {d.name} ({DEVICE_KIND_LABEL[d.kind]})
                </option>
              ))}
            </select>
            <Link href={`/bandwidth/devices/${device.id}`} className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              ดูอุปกรณ์นี้
            </Link>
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
              const label = m ? `port ${n} — วงจรนี้` : h ? `port ${n} — จอง: ${h.orgName}` : o ? `port ${n} — ${o.owner}${o.contractNo ? ` (${o.contractNo})` : ""}` : `port ${n} — ว่าง`;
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
          <p className="mb-2 text-sm font-medium">port ที่วงจรนี้ใช้ ({ports.length})</p>
          <ul className="flex flex-col gap-1 text-sm">
            {ports.map((p) => (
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
                <span className="text-ink-muted">{[serviceText(p), p.note].filter(Boolean).length ? ` — ${[serviceText(p), p.note].filter(Boolean).join(" · ")}` : ""}</span>
              </li>
            ))}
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
              <Link href={`/bandwidth/devices/${device.id}`} className="mt-2 w-fit text-sm font-medium text-primary underline-offset-4 hover:underline">
                จัดการที่หน้าอุปกรณ์
              </Link>
              {heldOpen && canEdit && <ReservedPicker lineId={lineId} customerId={customerId} rows={[heldOpen]} onDone={() => setOpenNo(null)} />}
            </div>
            <div className={cn(panelFooter, "mt-auto")}>
              <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
            </div>
          </div>
        )}
        {openNo && device && !otherOpen && (
          <PortForm
            key={`${device.id}-${openNo}`}
            lineId={lineId}
            device={device}
            portNo={openNo}
            port={mineOpen ?? null}
            canEdit={canEdit}
            onDone={() => setOpenNo(null)}
            // ผูกได้เฉพาะ port บนอุปกรณ์ที่ปลายวงจร (แบบเดียวกับการเพิ่ม port) — ที่อื่นหน้านี้เปิดแก้/ลบไม่ได้
            reserved={!mineOpen && canEdit ? <ReservedPicker lineId={lineId} customerId={customerId} rows={reserved.filter((r) => devices.some((d) => d.id === r.deviceId))} onDone={() => setOpenNo(null)} /> : null}
          />
        )}
      </SidePanel>
    </section>
  );
}

/**
 * "ใช้ port ที่จองไว้" — ผูก port ที่จองกับวงจรนี้ (การจองเป็น "ผูกสัญญาแล้ว")
 * การจองของคู่สัญญาวงจรนี้ขึ้นก่อนและเน้น; ของหน่วยงานอื่นเตือนแต่ยังผูกได้ (เช่น จองในนามหน่วยงานย่อย/ชื่อสะกดต่างกัน)
 */
function ReservedPicker({ lineId, customerId, rows, onDone }: { lineId: string; customerId: string; rows: ReservedPort[]; onDone: () => void }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<string>();
  const sorted = [...rows].sort((a, b) => Number(b.customerId === customerId) - Number(a.customerId === customerId));
  const bind = (r: ReservedPort) =>
    start(async () => {
      const res = await bindReservedPort(lineId, r.deviceId, r.portNo);
      if (res.ok) onDone();
      else setMessage(res.message ?? Object.values(res.errors ?? {}).find(Boolean) ?? "ผูกไม่สำเร็จ — ลองใหม่อีกครั้ง");
    });

  return (
    <section aria-labelledby="reserved-title" className="flex flex-col gap-2 border-t border-divider pt-5">
      <h3 id="reserved-title" className="text-sm font-medium">
        ใช้ port ที่จองไว้
      </h3>
      <FormMessage message={message} />
      {!sorted.length && <p className="text-sm text-ink-muted">ไม่มี port ที่จองไว้ในอุปกรณ์ปลายวงจรนี้</p>}
      <ul className="flex flex-col gap-2 empty:hidden">
        {sorted.map((r) => {
          const match = r.customerId === customerId;
          return (
            <li key={`${r.deviceId}-${r.portNo}`}>
              <button
                type="button"
                disabled={pending}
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
                  {match && " · คู่สัญญาของวงจรนี้"}
                </span>
                {!match && <span className="text-ink">ไม่ใช่คู่สัญญาของวงจรนี้ — ตรวจสอบให้แน่ใจก่อนผูก (ผูกได้)</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PortForm({
  lineId,
  device,
  portNo,
  port: p,
  canEdit,
  onDone,
  reserved,
}: {
  lineId: string;
  device: AssignDevice;
  portNo: number;
  port: CircuitPort | null;
  canEdit: boolean;
  onDone: () => void;
  /** ส่วน "ใช้ port ที่จองไว้" (เฉพาะตอนเพิ่ม port) */
  reserved?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveCircuitPort.bind(null, lineId, !p), {});
  const e = state.errors ?? {};
  const [serviceType, setServiceType] = useState<BandwidthServiceType | "">(p?.serviceType ?? "");

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  if (!canEdit) {
    return (
      <div className="flex flex-1 flex-col">
        <div className="flex flex-col gap-2 px-6 py-5">
          <p className="text-sm text-ink-muted">{p ? "วงจรนี้ใช้ port นี้" : "port ว่าง"}</p>
          {p && <p>{[serviceText(p), p.note].filter(Boolean).join(" · ") || "ไม่ระบุ service type"}</p>}
        </div>
        <div className={cn(panelFooter, "mt-auto")}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ปิด</SheetClose>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-col gap-5 px-6 py-5 [&>*]:shrink-0">
        <FormMessage message={state.message} />
        <input type="hidden" name="deviceId" value={device.id} />
        <input type="hidden" name="portNo" value={portNo} />
        <p className="text-sm text-ink-muted">{p ? "แก้ไขการใช้งาน port นี้ของวงจร" : "กำหนด port นี้ให้วงจรนี้ (ผู้ใช้งาน = คู่สัญญาของสัญญา)"}</p>
        {e.portNo && <p className="text-sm text-danger">{e.portNo}</p>}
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
        {p && <p className="text-sm text-ink-subtle">แก้ไขล่าสุด {formatDateTimeBE(p.updatedAt)} · {p.updatedBy}</p>}
        {reserved}
      </div>
      <div className={cn(panelFooter, "mt-auto")}>
        {p && (
          <ConfirmDelete
            action={async () => {
              const r = await clearPort(device.id, portNo);
              if (r.ok) onDone();
              return r;
            }}
            title={`ลบ port ${portNo} ออกจากวงจรนี้?`}
            description="port จะกลับเป็นว่าง — ประวัติการแก้ไขยังอยู่ใน audit log"
            trigger="ลบ"
            triggerClassName={buttonVariants({ variant: "outline", size: "lg" })}
          />
        )}
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}
