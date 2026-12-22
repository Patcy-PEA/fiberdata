"use client";

import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { pairPortText, type PairPort, type RoutePairs } from "@/lib/bandwidth/pairs";
import type { PickDevice } from "@/lib/bandwidth/route-devices";
import { PairPortSheet } from "./pair-port-sheet";

/**
 * port ของเส้นทางที่ยังไม่ครบคู่ (ต้นทาง/ปลายทาง) — แต่ละ port มีปุ่ม "เลือก port …ให้คู่กัน" (แผงเลือก port อีกปลาย บันทึก + จับคู่ทันที)
 * วงจรที่จับคู่แล้วดู/แก้ไขจากแผง port (ปุ่ม "แก้ไขคู่")
 */
export function UnpairedPorts({
  routeId,
  data,
  canEdit,
  devicesA,
  devicesZ,
  endA,
  endZ,
  sites,
}: {
  routeId: string;
  data: RoutePairs;
  canEdit: boolean;
  /** อุปกรณ์ที่ต้นทาง/ปลายทาง — ใช้เลือก port คู่ของอีกปลาย */
  devicesA: PickDevice[];
  devicesZ: PickDevice[];
  /** ชื่อปลาย + สถานที่ที่ผูก (null = ยังไม่ผูก → แผงให้เลือกสถานที่) */
  endA: { name: string; siteId: string | null };
  endZ: { name: string; siteId: string | null };
  sites: { id: string; name: string }[];
}) {
  const { openA, openZ } = data;
  const [pairFor, setPairFor] = useState<{ port: PairPort; side: "ต้นทาง" | "ปลายทาง" } | null>(null);
  if (!openA.length && !openZ.length) return null;
  const rows = [...openA.map((port) => ({ port, side: "ต้นทาง" as const })), ...openZ.map((port) => ({ port, side: "ปลายทาง" as const }))];

  return (
    <section aria-labelledby="unpaired-title" className="rounded-control border border-brand-gold/50 bg-brand-gold/10 px-4 py-3 text-sm">
      <h2 id="unpaired-title" className="font-semibold">
        ยังไม่ครบคู่ {rows.length} port
      </h2>
      <ul className="divide-y divide-brand-gold/25">
        {rows.map(({ port, side }) => (
          <li key={port.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2">
            <span className="min-w-0 flex-1 basis-56 break-words">
              <span className="text-ink-muted">{side}</span> {pairPortText(port)}
            </span>
            {canEdit && (
              <button type="button" onClick={() => setPairFor({ port, side })} className={buttonVariants({ variant: "outline", size: "sm" })}>
                เลือก port {side === "ต้นทาง" ? "ปลายทาง" : "ต้นทาง"}ให้คู่กัน
              </button>
            )}
          </li>
        ))}
      </ul>
      {pairFor && (
        <PairPortSheet
          key={pairFor.port.id}
          routeId={routeId}
          port={pairFor.port}
          side={pairFor.side}
          devices={pairFor.side === "ต้นทาง" ? devicesZ : devicesA}
          otherEnd={pairFor.side === "ต้นทาง" ? endZ : endA}
          sites={sites}
          onClose={() => setPairFor(null)}
        />
      )}
    </section>
  );
}
