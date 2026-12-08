"use client";

import { useState, useTransition } from "react";
import { savePairPort } from "@/app/(app)/bandwidth/actions";
import { inputCls } from "@/components/customers/form-bits";
import { panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { SheetClose } from "@/components/ui/sheet";
import { pairPortText, type PairPort } from "@/lib/bandwidth/pairs";
import { portState } from "@/lib/bandwidth/port-state";
import type { PickDevice } from "@/lib/bandwidth/route-devices";
import { DEFAULT_PORTS, DEVICE_KIND_LABEL, NEW_DEVICE_PREFIX } from "@/lib/bandwidth/standard";
import { cn } from "@/lib/utils";
import { PORT_CELL } from "./port-tone";

type End = "ต้นทาง" | "ปลายทาง";

/**
 * เลือก port อีกปลายให้ port ที่ยังไม่มีคู่ → "บันทึกและจับคู่" (ผู้ใช้งาน/สัญญาคัดลอกจาก port คู่ — วงจรเดียวกัน)
 * อีกปลายยังไม่ผูกสถานที่ = เลือกสถานที่ก่อน (บันทึกแล้วผูกให้เส้นทาง + สร้าง Access Switch 48 port ให้)
 */
export function PairPortSheet({
  routeId,
  port,
  side,
  devices,
  otherEnd,
  sites,
  onClose,
}: {
  routeId: string;
  /** port ที่ยังไม่มีคู่ */
  port: PairPort;
  /** ปลายของ port นั้น */
  side: End;
  /** อุปกรณ์ที่อีกปลาย (ว่าง = ยังไม่มีอุปกรณ์) */
  devices: PickDevice[];
  /** อีกปลายของเส้นทาง: ชื่อ + สถานที่ที่ผูก (null = ยังไม่ผูก) */
  otherEnd: { name: string; siteId: string | null };
  /** สถานที่ทั้งหมด — ใช้เมื่ออีกปลายยังไม่ผูกสถานที่ */
  sites: { id: string; name: string }[];
  onClose: () => void;
}) {
  const other: End = side === "ต้นทาง" ? "ปลายทาง" : "ต้นทาง";
  // ชื่อปลายตรงกับชื่อสถานที่ในทะเบียน = เลือกไว้ให้ก่อน
  const [siteId, setSiteId] = useState(otherEnd.siteId ?? sites.find((s) => s.name === otherEnd.name)?.id ?? "");
  const siteName = sites.find((s) => s.id === siteId)?.name ?? otherEnd.name;
  // ไม่มีอุปกรณ์ที่อีกปลาย = อุปกรณ์เริ่มต้น (สร้างตอนบันทึก)
  const choices: PickDevice[] = devices.length
    ? devices
    : siteId
      ? [{ id: `${NEW_DEVICE_PREFIX}${siteId}`, name: "OT Switch", kind: "ACCESS_SWITCH", siteId, siteName, portCount: DEFAULT_PORTS.ACCESS_SWITCH, ports: [], role: other }]
      : [];
  const [deviceId, setDeviceId] = useState(choices[0]?.id ?? "");
  const device = choices.find((d) => d.id === deviceId) ?? choices[0];
  const [picked, setPicked] = useState<number | null>(null);
  const [err, setErr] = useState("");
  // บันทึกสำเร็จ → แสดงสรุปก่อนปิด (ไม่ปิดเอง)
  const [done, setDone] = useState<{ no: number; deviceName: string; siteName: string; created: boolean; linkedSite: boolean } | null>(null);
  const [saving, startSaving] = useTransition();
  const byNo = new Map((device?.ports ?? []).map((p) => [p.portNo, p]));

  const save = () =>
    startSaving(async () => {
      if (!device || !picked) return;
      const fd = new FormData();
      fd.set("deviceId", device.id);
      fd.set("portNo", String(picked));
      const r = await savePairPort(routeId, port.id, {}, fd);
      if (!r.ok) return setErr(r.message ?? Object.values(r.errors ?? {})[0] ?? "บันทึกไม่สำเร็จ");
      setDone({ no: picked, deviceName: device.name, siteName: device.siteName, created: device.id.startsWith(NEW_DEVICE_PREFIX), linkedSite: !otherEnd.siteId });
    });

  if (done) {
    const mine = { side, text: pairPortText(port) };
    const theirs = { side: other, text: `${done.siteName} · ${done.deviceName} port ${done.no}` };
    const [first, second] = side === "ต้นทาง" ? [mine, theirs] : [theirs, mine];
    return (
      <SidePanel open onClose={onClose} eyebrow="จับคู่สำเร็จ" title="สรุปวงจร">
        <div className="flex min-h-0 flex-1 flex-col">
          <dl className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
            {[first, second].map((x) => (
              <div key={x.side}>
                <dt className="mb-1 text-sm text-ink-muted">{x.side}</dt>
                <dd className="font-medium break-words">{x.text}</dd>
              </div>
            ))}
            {port.contractNo && (
              <div>
                <dt className="mb-1 text-sm text-ink-muted">สัญญา</dt>
                <dd className="font-medium">{port.contractNo}</dd>
              </div>
            )}
            <p className="text-sm text-ink-muted">
              ผู้ใช้งานและสัญญาของ port {other}คัดลอกจาก port คู่ และจับคู่เป็นวงจรเดียวกันแล้ว
              {done.linkedSite && <><br />ผูกสถานที่ {done.siteName} เป็นปลาย{other}ของเส้นทางแล้ว</>}
              {done.created && <><br />สร้าง Access Switch {DEFAULT_PORTS.ACCESS_SWITCH} port ที่สถานที่นี้แล้ว</>}
            </p>
          </dl>
          <div className={cn(panelFooter, "mt-auto")}>
            <button type="button" onClick={onClose} className={buttonVariants({ size: "lg" })}>
              ปิด
            </button>
          </div>
        </div>
      </SidePanel>
    );
  }

  return (
    <SidePanel open onClose={onClose} eyebrow={`คู่กับ ${side} ${pairPortText(port)}`} title="เลือก port คู่ของวงจร">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
          <p className="text-sm text-ink-muted">
            เลือก port number ที่{other} <span className="font-medium text-primary">{device?.siteName ?? otherEnd.name}</span>
            <br />
            ผู้ใช้งานและสัญญาเดียวกับ port คู่ — บันทึกแล้วจับคู่เป็นวงจรเดียวกันทันที
          </p>

          {!otherEnd.siteId && (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pair-site" className="text-sm font-medium">
                สถานที่{other}
              </label>
              <FormSelect
                id="pair-site"
                value={siteId}
                onChange={(e) => {
                  setSiteId(e.target.value);
                  setDeviceId("");
                  setPicked(null);
                }}
                className={cn(inputCls, "h-11 pr-8 text-sm")}
              >
                <option value="">— เลือกสถานที่ —</option>
                {sites
                  .filter((s) => s.id !== port.siteId)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </FormSelect>
              <p className="text-xs text-ink-muted">“{otherEnd.name}” ยังไม่ผูกสถานที่ในทะเบียน — บันทึกแล้วผูกสถานที่นี้ให้เส้นทาง และสร้าง Access Switch 48 port ให้</p>
            </div>
          )}

          {choices.length > 1 && (
            <FormSelect
              aria-label="อุปกรณ์"
              value={device?.id ?? ""}
              onChange={(e) => {
                setDeviceId(e.target.value);
                setPicked(null);
              }}
              className={cn(inputCls, "h-11 pr-8 text-sm")}
            >
              {choices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.siteName} · {d.name} ({DEVICE_KIND_LABEL[d.kind]})
                </option>
              ))}
            </FormSelect>
          )}
          {device && choices.length === 1 && (
            <p className="text-sm font-medium break-words">
              <span className="text-ink-muted">{other}: </span>
              {device.siteName} · {device.name}
              {device.id.startsWith(NEW_DEVICE_PREFIX) && <span className="font-normal text-ink-muted"> (สร้างใหม่ตอนบันทึก)</span>}
            </p>
          )}

          {err && (
            <p role="alert" className="text-sm text-danger">
              {err}
            </p>
          )}

          {device ? (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-2" aria-label="เลือก port">
              {Array.from({ length: device.portCount }, (_, i) => i + 1).map((n) => {
                const taken = byNo.has(n);
                const on = picked === n;
                return (
                  <li key={n}>
                    <button
                      type="button"
                      disabled={taken || saving}
                      aria-pressed={on}
                      onClick={() => setPicked(on ? null : n)}
                      aria-label={taken ? `port ${n} — ไม่ว่าง` : `port ${n} — ${on ? "เลือกอยู่" : "ว่าง"}`}
                      className={cn(
                        "flex h-12 w-full items-center justify-center rounded-control border text-base font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        on ? "border-primary bg-primary text-white ring-2 ring-primary/30" : PORT_CELL[portState(byNo.get(n))],
                        taken && "opacity-50",
                      )}
                    >
                      {n}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-control border border-dashed border-border px-4 py-6 text-center text-sm text-ink-muted">เลือกสถานที่{other}ก่อน แล้วจึงเลือก port</p>
          )}
        </div>
        <div className={cn(panelFooter, "mt-auto")}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
          <button type="button" disabled={saving || !picked || !device} onClick={save} className={buttonVariants({ size: "lg" })}>
            {saving ? "กำลังบันทึก…" : picked ? `บันทึก port ${picked} และจับคู่` : "บันทึกและจับคู่"}
          </button>
        </div>
      </div>
    </SidePanel>
  );
}
