"use client";

import { Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { clearPort, saveCircuitPort, type FormState } from "@/app/(app)/bandwidth/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { BandwidthServiceType } from "@/generated/prisma/enums";
import type { AssignDevice, CircuitPort } from "@/lib/bandwidth/load-circuits";
import { SERVICE_TYPE_LABEL, SERVICE_TYPES } from "@/lib/bandwidth/standard";
import { formatDateTimeBE } from "@/lib/format";
import { cn } from "@/lib/utils";

const card = "rounded-card border border-border bg-card shadow-card";
const serviceText = (p: CircuitPort) => (p.serviceType ? (p.serviceType === "OTHER" ? (p.serviceTypeOther ?? "อื่น ๆ") : SERVICE_TYPE_LABEL[p.serviceType]) : null);

type Panel = { mode: "new" } | { mode: "edit"; port: CircuitPort };

/** port บนอุปกรณ์ที่กำหนดให้วงจรนี้ — เพิ่ม/แก้ไข/ลบ (กบท. และ กบข./กดส.) */
export function CircuitPorts({ lineId, ports, devices, canEdit }: { lineId: string; ports: CircuitPort[]; devices: AssignDevice[]; canEdit: boolean }) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  return (
    <section aria-labelledby="ports-title" className={card}>
      <div className="flex flex-wrap items-center gap-3 border-b border-divider px-5 py-4">
        <div className="min-w-0 flex-1 basis-56">
          <h2 id="ports-title" className="text-lg font-semibold">
            port บนอุปกรณ์ที่ใช้วงจรนี้
          </h2>
          <p className="text-sm text-ink-muted">{ports.length ? `${ports.length} port` : "ยังไม่ได้กำหนด port"}</p>
        </div>
        {canEdit && (
          <button type="button" onClick={() => setPanel({ mode: "new" })} disabled={!devices.length} className={buttonVariants({ size: "lg" })}>
            <Plus aria-hidden="true" /> เพิ่ม port
          </button>
        )}
      </div>
      {ports.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">
          {!canEdit || devices.length ? "ยังไม่มี port ที่กำหนดให้วงจรนี้" : "ยังไม่มีอุปกรณ์ในระบบ — กด “เพิ่มอุปกรณ์” ด้านบนก่อน แล้วจึงกำหนด port"}
        </p>
      ) : (
        <ul className="divide-y divide-divider">
          {ports.map((p) => (
            <li key={`${p.deviceId}-${p.portNo}`} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4">
              <div className="min-w-0 flex-1 basis-56">
                <Link href={`/bandwidth/devices/${p.deviceId}`} className="font-semibold break-words text-primary underline-offset-4 hover:underline">
                  {p.siteName} · {p.deviceName} port {p.portNo}
                </Link>
                <p className="text-sm text-ink-muted">{[serviceText(p), p.note].filter(Boolean).join(" · ") || "ไม่ระบุ service type"}</p>
                <p className="text-sm text-ink-subtle">
                  แก้ไขล่าสุด {formatDateTimeBE(p.updatedAt)} · {p.updatedBy}
                </p>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => setPanel({ mode: "edit", port: p })} className={buttonVariants({ variant: "outline" })}>
                    <Pencil aria-hidden="true" /> แก้ไข
                  </button>
                  <ConfirmDelete
                    action={() => clearPort(p.deviceId, p.portNo)}
                    title={`ลบ port ${p.portNo} ออกจากวงจรนี้?`}
                    description="port จะกลับเป็นว่าง — ประวัติการแก้ไขยังอยู่ใน audit log"
                    trigger="ลบ"
                    triggerClassName={buttonVariants({ variant: "outline" })}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <SidePanel open={panel !== null} onClose={close} eyebrow="port ของวงจร" title={panel?.mode === "edit" ? `แก้ไข port ${panel.port.portNo}` : "เพิ่ม port"}>
        {panel && <PortForm key={panel.mode === "edit" ? `${panel.port.deviceId}-${panel.port.portNo}` : "new"} lineId={lineId} panel={panel} devices={devices} onDone={close} />}
      </SidePanel>
    </section>
  );
}

function PortForm({ lineId, panel, devices, onDone }: { lineId: string; panel: Panel; devices: AssignDevice[]; onDone: () => void }) {
  const p = panel.mode === "edit" ? panel.port : null;
  const [state, formAction, pending] = useActionState<FormState, FormData>(saveCircuitPort.bind(null, lineId, !p), {});
  const e = state.errors ?? {};
  const [deviceId, setDeviceId] = useState(p?.deviceId ?? devices[0]?.id ?? "");
  const [serviceType, setServiceType] = useState<BandwidthServiceType | "">(p?.serviceType ?? "");
  const device = devices.find((d) => d.id === deviceId);
  const free = device ? Array.from({ length: device.portCount }, (_, i) => i + 1).filter((n) => !device.used.includes(n)) : [];

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-col gap-5 px-6 py-5 [&>*]:shrink-0">
        <FormMessage message={state.message} />
        {p ? (
          <>
            <input type="hidden" name="deviceId" value={p.deviceId} />
            <input type="hidden" name="portNo" value={p.portNo} />
            <p className="font-medium break-words">
              {p.siteName} · {p.deviceName} port {p.portNo}
            </p>
          </>
        ) : (
          <>
            <Field id="deviceId" label="อุปกรณ์" required error={e.deviceId}>
              <select {...fieldProps("deviceId", e.deviceId)} value={deviceId} onChange={(x) => setDeviceId(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.siteName} · {d.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field id="portNo" label="port" required hint={free.length ? `ว่าง ${free.length} port` : "อุปกรณ์นี้ไม่มี port ว่าง"} error={e.portNo}>
              <select {...fieldProps("portNo", e.portNo)} key={deviceId} defaultValue={free[0]} disabled={!free.length} className={cn(inputCls, "h-11 pr-8 disabled:opacity-60")}>
                {free.map((n) => (
                  <option key={n} value={n}>
                    port {n}
                  </option>
                ))}
              </select>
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
      </div>
      <div className={cn(panelFooter, "mt-auto")}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending || (!p && !free.length)} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}
