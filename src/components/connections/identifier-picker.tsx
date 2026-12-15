"use client";

import { ListChecks } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { RegistryDevice, RegistrySegment } from "@/lib/connections/load";
import { formatNumbers, parseNumbers, toggleNumber } from "@/lib/connections/pick";
import type { ConnectionLineDraft } from "@/lib/connections/validate";
import { findSegment, normNode } from "@/lib/contracts/routes";
import { cn } from "@/lib/utils";

const FIBER = ["DARK_FIBER", "SUBMARINE", "OPGW"];
const chip = "inline-flex size-8 items-center justify-center rounded-md border text-xs tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** ปุ่มกดเลือก core (Fiber) / port (Bandwidth) ที่ว่างจากทะเบียน — เขียนลงช่องหมายเลขให้ ผู้ใช้ยังพิมพ์เองได้ */
export function IdentifierPicker({
  line,
  segments,
  devices,
  label,
  onPick,
}: {
  line: ConnectionLineDraft;
  segments: RegistrySegment[];
  devices: RegistryDevice[];
  label: string;
  onPick: (patch: Partial<ConnectionLineDraft>) => void;
}) {
  const fiber = FIBER.includes(line.serviceType);
  if (!fiber && line.serviceType !== "BANDWIDTH") return null;

  let body: React.ReactNode;
  if (fiber) {
    const hit = findSegment(segments, line.serviceType, line.cableType || null, line.origin, line.destination);
    const seg = hit ? segments.find((s) => s.id === hit.id) : undefined;
    if (!seg) {
      body = <p className="text-sm text-ink-muted">กรอกต้นทางและปลายทางที่มีในระบบก่อน แล้วจะเลือก core ที่ว่างได้ — หรือพิมพ์เลข core เองก็ได้</p>;
    } else {
      const picked = parseNumbers(line.identifiers);
      body = (
        <>
          <p className="mb-2 text-sm text-ink">
            {seg.nodeA} – {seg.nodeB}
            <span className="ml-2 text-ink-muted">ว่าง {seg.freeCores.length} จาก {seg.totalCores} core</span>
          </p>
          {seg.freeCores.length === 0 ? (
            <p className="text-sm text-ink-muted">ไม่มี core ว่างในเส้นทางนี้</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {seg.freeCores.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={picked.includes(n)}
                  onClick={() => {
                    const identifiers = toggleNumber(line.identifiers, n);
                    const count = parseNumbers(identifiers).length;
                    onPick({ identifiers, ...(count > 0 ? { quantity: String(count) } : {}) });
                  }}
                  className={cn(chip, picked.includes(n) ? "border-brand-purple bg-brand-purple-soft font-semibold text-primary" : "border-divider bg-surface text-ink hover:border-brand-purple/40")}
                >
                  {n}
                </button>
              ))}
            </div>
          )}
        </>
      );
    }
  } else {
    const devs = devices.filter((d) => d.siteNames.some((s) => normNode(s) === normNode(line.origin)));
    if (devs.length === 0) {
      body = <p className="text-sm text-ink-muted">กรอกต้นทางเป็นสถานที่ที่ติดตั้งอุปกรณ์ Bandwidth ก่อน แล้วจะเลือก port ที่ว่างได้ — หรือพิมพ์เลข port เองก็ได้</p>;
    } else {
      const single = devs.length === 1;
      // หลายอุปกรณ์: เก็บเป็น "ชื่ออุปกรณ์: 1-2; อุปกรณ์อื่น: 5" เพื่อไม่ให้เลข port ชนกัน
      const segs = line.identifiers.split(";").map((s) => s.trim()).filter(Boolean);
      const textOf = (d: RegistryDevice) => (single ? line.identifiers : (segs.find((s) => s.startsWith(`${d.name}:`))?.slice(d.name.length + 1) ?? ""));
      const write = (d: RegistryDevice, text: string) => {
        if (single) return onPick({ identifiers: text });
        const rest = segs.filter((s) => !s.startsWith(`${d.name}:`));
        onPick({ identifiers: [...rest, ...(text ? [`${d.name}: ${text}`] : [])].join("; ") });
      };
      body = (
        <div className="flex flex-col gap-3">
          {devs.map((d) => {
            const picked = parseNumbers(textOf(d));
            return (
              <div key={d.id}>
                <p className="mb-1.5 text-sm text-ink">
                  {d.name}
                  <span className="ml-2 text-ink-muted">ว่าง {d.freePorts.length} จาก {d.portCount} port</span>
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {d.freePorts.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={picked.includes(n)}
                      onClick={() => write(d, formatNumbers(picked.includes(n) ? picked.filter((x) => x !== n) : [...picked, n]))}
                      className={cn(chip, picked.includes(n) ? "border-brand-purple bg-brand-purple-soft font-semibold text-primary" : "border-divider bg-surface text-ink hover:border-brand-purple/40")}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      );
    }
  }

  return (
    <Popover>
      <PopoverTrigger
        aria-label={label}
        title={label}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-ink-subtle outline-none hover:bg-brand-purple-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ListChecks className="size-4" aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-80 w-80 overflow-y-auto p-3">
        {body}
      </PopoverContent>
    </Popover>
  );
}
