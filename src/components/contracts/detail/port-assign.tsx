"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PickPortSheet } from "@/components/bandwidth/pick-port-sheet";
import type { PickDevice } from "@/lib/bandwidth/route-devices";
import { cn } from "@/lib/utils";
import { pendingPill } from "./bits";

const focus = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * ป้าย "รอระบุ port" ของรายการ Bandwidth ในตารางสัญญา
 * - กบท. และ กบข./กดส. (มี devices): เปิดแผงด้านขวาเลือก port ว่างจากตารางอุปกรณ์ได้เลย (แบบเดียวกับแผงระบุเลข core)
 * - ผู้บริหาร: ลิงก์ไปหน้าเส้นทาง (ดูอย่างเดียว)
 */
export function PendingPorts({
  routeId,
  href,
  routeName,
  contract,
  left,
  devices,
}: {
  routeId: string;
  /** ชื่อเส้นทางส่งต่อไปแผงระบุ port */
  routeName: string;
  href: string;
  contract: { id: string; contractNo: string; companyName: string };
  /** port ที่สัญญายังขาด (จำนวนวงจร − port ที่ระบุแล้ว) */
  left: number;
  devices?: PickDevice[];
}) {
  const [open, setOpen] = useState(false);
  const text = `รอระบุ port${left > 1 ? ` อีก ${left} port` : ""}`;
  if (!devices?.length)
    return (
      <Link href={href} title="ดูเส้นทางนี้" className={cn(pendingPill, focus, "hover:bg-brand-gold/30")}>
        {text}
      </Link>
    );
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={cn(pendingPill, focus, "cursor-pointer gap-0.5 pr-1 hover:bg-brand-gold/30")}>
        {text}
        <ChevronRight className="size-3.5" aria-hidden="true" />
      </button>
      {open && <PickPortSheet open onClose={() => setOpen(false)} routeId={routeId} routeName={routeName} contract={contract} left={left} devices={devices} />}
    </>
  );
}
