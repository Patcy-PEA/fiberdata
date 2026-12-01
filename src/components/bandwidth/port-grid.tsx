"use client";

import { Zap } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState } from "react";
import { clearPort, movePort, setPort, type FormState } from "@/app/(app)/bandwidth/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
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

const OWNERS: AssetOwnerType[] = ["CUSTOMER", "PEA", "OTHER"];
const choice =
  "flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-input bg-surface px-3 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";

const portName = (c: Cell) => `port ${c.no}${c.hint?.alt ? ` (${c.hint.alt})` : ""}`;
const ownerText = (p: PortRow) =>
  p.status !== "IN_USE" ? PORT_STATE_LABEL[portState(p)] : p.ownerType === "CUSTOMER" ? (p.ownerCustomer?.companyName ?? "คู่สัญญา") : (p.ownerName ?? PORT_OWNER_LABEL[p.ownerType ?? "OTHER"]);
const routeText = (o: string, d: string | null) => (d ? `${o} → ${d}` : `${o} (จุดเดียว)`);
const serviceText = (p: PortRow) => (p.serviceType ? (p.serviceType === "OTHER" ? (p.serviceTypeOther ?? "อื่น ๆ") : SERVICE_TYPE_LABEL[p.serviceType]) : null);

const cellLabel = (c: Cell) =>
  `${portName(c)} — ${c.port ? (c.port.status === "IN_USE" ? `${PORT_OWNER_LABEL[c.port.ownerType ?? "OTHER"]}: ${ownerText(c.port)}${c.port.contract ? ` (${c.port.contract.contractNo})` : ""}` : `${ownerText(c.port)}${c.port.note ? `: ${c.port.note}` : ""}`) : `ว่าง${c.hint ? ` · แนะนำ ${c.hint.label}` : ""}`}`;

/** port ทุกช่องของอุปกรณ์ ลงสีตามผู้ใช้งาน — กดเพื่อดู/กำหนดว่าใครใช้ (port ว่างแสดงชื่อแนะนำตามมาตรฐาน กฟภ. เป็นตัวอักษรจาง) */
export function PortGrid({ device, ports, counts, options }: { device: Device; ports: PortRow[]; counts: PortCounts; options: PortOptions | null }) {
  const [openNo, setOpenNo] = useState<number | null>(null);
  const byNo = new Map(ports.map((p) => [p.portNo, p]));
  const cells: Cell[] = Array.from({ length: device.portCount }, (_, i) => ({ no: i + 1, port: byNo.get(i + 1) ?? null, hint: portHint(device, i + 1) }));
  const selected = cells.find((c) => c.no === openNo) ?? null;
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
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-2" aria-label={`port ทั้ง ${device.portCount} port`}>
        {cells.map((c) => {
          const state = portState(c.port);
          const tone = PORT_CELL[state];
          const dark = state !== "FREE" && state !== "OTHER" && state !== "RESERVED";
          return (
            <li key={c.no}>
              <button
                type="button"
                onClick={() => setOpenNo(c.no)}
                aria-label={cellLabel(c)}
                className={cn(
                  "flex h-full min-h-[76px] w-full flex-col gap-0.5 rounded-control border px-3 py-2 text-left text-sm outline-none transition-shadow hover:shadow-card-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  tone,
                )}
              >
                <span className="flex items-center gap-1.5 font-semibold tabular-nums">
                  P{c.no}
                  {c.hint?.alt && <span className={cn("font-normal", dark ? "text-white/75" : "text-ink-muted")}>({c.hint.alt})</span>}
                  {c.hint?.surge && <Zap className="ml-auto size-3.5 shrink-0" aria-hidden="true" />}
                </span>
                {c.port ? (
                  <>
                    <span className="line-clamp-2 font-medium break-words">{ownerText(c.port)}</span>
                    {(c.port.contract || serviceText(c.port) || (!c.port.route && c.port.lineOrigin)) && (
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
          <PortPanel
            key={selected.no}
            device={device}
            cell={selected}
            options={options}
            freePorts={cells.filter((c) => !c.port).map((c) => c.no)}
            onDone={() => setOpenNo(null)}
          />
        )}
      </SidePanel>
    </>
  );
}

function PortInfo({ p }: { p: PortRow }) {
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

function PortPanel({ device, cell, options, freePorts, onDone }: { device: Device; cell: Cell; options: PortOptions | null; freePorts: number[]; onDone: () => void }) {
  const p = cell.port;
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
