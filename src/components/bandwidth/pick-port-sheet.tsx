"use client";

import { FormSelect } from "@/components/ui/form-select";
import { useState, useTransition } from "react";
import { saveRoutePort } from "@/app/(app)/bandwidth/actions";
import { inputCls } from "@/components/customers/form-bits";
import { panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { portState, type PortState } from "@/lib/bandwidth/port-state";
import type { PickDevice } from "@/lib/bandwidth/route-devices";
import { DEVICE_KIND_LABEL } from "@/lib/bandwidth/standard";
import { cn } from "@/lib/utils";
import { PORT_CELL } from "./port-tone";

/**
 * แผง "ระบุ port" ของสัญญาบนเส้นทาง Bandwidth — เลือก port ว่างจากตารางของอุปกรณ์ (หลาย port ตามจำนวนวงจรที่ยังขาด) แล้วบันทึก
 * ผู้ใช้งานมาจากสัญญา จึงไม่ต้องกรอกอะไรอีก; ใช้ทั้งหน้าเส้นทางและหน้าสัญญา
 */
export function PickPortSheet({
  open,
  onClose,
  routeId,
  routeName,
  contract,
  left,
  devices,
  initialDeviceId,
}: {
  open: boolean;
  onClose: () => void;
  routeId: string;
  /** ชื่อเส้นทางที่แสดงในแผง (ต้นทาง → ปลายทาง) */
  routeName: string;
  contract: { id: string; contractNo: string; companyName: string };
  /** จำนวน port ที่สัญญายังขาด = เลือกได้ไม่เกินนี้ (1 วงจร = 1 port) */
  left: number;
  devices: PickDevice[];
  initialDeviceId?: string;
}) {
  const [deviceId, setDeviceId] = useState(initialDeviceId ?? devices[0]?.id ?? "");
  const [picked, setPicked] = useState<number[]>([]);
  const [err, setErr] = useState("");
  const [saving, startSaving] = useTransition();
  const device = devices.find((d) => d.id === deviceId) ?? devices[0];
  const byNo = new Map((device?.ports ?? []).map((p) => [p.portNo, p]));
  const close = () => {
    setPicked([]);
    setErr("");
    onClose();
  };
  /** สถานะที่แสดงในตาราง: ของเส้นทางนี้ = เข้ม, เส้นทางอื่น = น้ำเงินจาง, ชำรุด/จอง/กฟภ. ตามสถานะ */
  const stateOf = (n: number): PortState => {
    const p = byNo.get(n);
    if (!p) return "FREE";
    const s = portState(p);
    if (s === "FAULTY" || s === "RESERVED" || s === "PEA") return s;
    return p.routeId === routeId ? "CUSTOMER" : "OTHER";
  };
  // บันทึกทีละ port (แต่ละ port เป็น transaction + audit log ของตัวเอง); พลาดตัวไหนหยุดและแสดงข้อผิดพลาด ตัวที่บันทึกแล้วคงอยู่
  const save = () =>
    startSaving(async () => {
      if (!device) return;
      const done: number[] = [];
      for (const portNo of [...picked].sort((a, b) => a - b)) {
        const fd = new FormData();
        fd.set("deviceId", device.id);
        fd.set("portNo", String(portNo));
        fd.set("contractId", contract.id);
        const r = await saveRoutePort(routeId, true, {}, fd);
        if (!r.ok) {
          setPicked((cur) => cur.filter((n) => !done.includes(n)));
          setErr(`port ${portNo}: ${r.message ?? Object.values(r.errors ?? {})[0] ?? "บันทึกไม่สำเร็จ"}${done.length ? ` (บันทึกแล้ว ${done.length} port)` : ""}`);
          return;
        }
        done.push(portNo);
      }
      close();
    });

  return (
    <SidePanel open={open && !!device} onClose={close} eyebrow={`${contract.contractNo} · ${contract.companyName}`} title="ระบุ port">
      {device && (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
            <p className="text-sm text-ink-muted">
              เลือก port number ของเส้นทาง <span className="font-medium text-primary">{routeName}</span>
              <br />
              รวมจำนวน {left} port (1 วงจร = 1 port)
            </p>
            {devices.length > 1 ? (
              <>
                <label htmlFor="pick-device" className="sr-only">
                  อุปกรณ์
                </label>
                <FormSelect
                  id="pick-device"
                  value={device.id}
                  onChange={(e) => {
                    setDeviceId(e.target.value);
                    setPicked([]);
                  }}
                  className={cn(inputCls, "h-11 pr-8 text-sm")}
                >
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.role ? `${d.role}: ` : ""}
                      {d.siteName} · {d.name} ({DEVICE_KIND_LABEL[d.kind]})
                    </option>
                  ))}
                </FormSelect>
              </>
            ) : (
              <p className="text-sm font-medium break-words">
                {device.siteName} · {device.name}
              </p>
            )}
            <p className="text-sm font-medium tabular-nums">
              เลือกแล้ว {picked.length} จาก {left} port{picked.length ? ` (${[...picked].sort((a, b) => a - b).join(", ")})` : ""}
            </p>
            {err && (
              <p role="alert" className="text-sm text-danger">
                {err}
              </p>
            )}
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(48px,1fr))] gap-2" aria-label="เลือก port">
              {Array.from({ length: device.portCount }, (_, i) => i + 1).map((n) => {
                const taken = byNo.has(n);
                const on = picked.includes(n);
                const full = !on && picked.length >= left;
                return (
                  <li key={n}>
                    <button
                      type="button"
                      disabled={taken || saving || full}
                      aria-pressed={on}
                      onClick={() => setPicked((cur) => (cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]))}
                      aria-label={taken ? `port ${n} — ไม่ว่าง` : `port ${n} — ${on ? "เลือกอยู่" : "ว่าง"}`}
                      className={cn(
                        "flex h-12 w-full items-center justify-center rounded-control border text-base font-semibold tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        on ? "border-primary bg-primary text-white ring-2 ring-primary/30" : cn(PORT_CELL[stateOf(n)], stateOf(n) === "OTHER" && "opacity-50"),
                        (taken || full) && "opacity-50",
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
            <button type="button" disabled={saving || picked.length === 0} onClick={save} className={buttonVariants({ size: "lg" })}>
              {saving ? "กำลังบันทึก…" : picked.length ? `บันทึก ${picked.length} port` : "บันทึก"}
            </button>
          </div>
        </div>
      )}
    </SidePanel>
  );
}
