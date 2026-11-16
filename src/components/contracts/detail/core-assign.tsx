"use client";

import { ChevronRight, Pencil } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AssignForm } from "@/components/fiber/line-cores";
import { SidePanel } from "@/components/fiber/side-panel";
import type { CoreAssignTarget } from "@/lib/contracts/load-cores";
import { cn } from "@/lib/utils";
import { pill } from "./bits";

const coresText = (n: number) => `${n} ${n === 1 ? "core" : "cores"}`;
const pendingPill = cn(pill, "h-5 bg-brand-gold/15 px-2 text-primary ring-1 ring-brand-gold ring-inset");

/**
 * เลข core ของรายการบริการในตารางสัญญา
 * - กบข./กดส. (มี target): ป้าย "รอระบุ" / "แก้เลข core" เปิดแผงด้านขวาเลือกเลข core จากตาราง core ของเส้นทางนั้น
 * - สิทธิ์อื่น: ป้าย "รอระบุ" เป็นลิงก์ไปหน้าเส้นทาง (ผู้ระบุคือ กบข./กดส.)
 */
export function CoreNumbers({ numbered, pending, href, target }: { numbered: number[]; pending: number; href: string; target?: CoreAssignTarget }) {
  const [open, setOpen] = useState(false);
  const focus = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div className="mt-1 flex flex-wrap items-center gap-2">
      {numbered.length > 0 && <span className="text-xs text-ink-muted tabular-nums">core {numbered.join(", ")}</span>}
      {pending > 0 &&
        (target ? (
          <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={cn(pendingPill, focus, "cursor-pointer gap-0.5 pr-1 hover:bg-brand-gold/30")}>
            รอระบุ จำนวน {coresText(pending)}
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </button>
        ) : (
          <Link href={href} title="กบข./กดส. ระบุเลข core ในหน้าเส้นทาง" className={cn(pendingPill, focus, "hover:bg-brand-gold/30")}>
            รอระบุ จำนวน {coresText(pending)}
          </Link>
        ))}
      {pending === 0 && numbered.length > 0 && target && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          className={cn(focus, "inline-flex h-5 items-center gap-1 rounded-full px-1.5 text-xs font-medium text-primary hover:bg-brand-purple-soft")}
        >
          <Pencil className="size-3" aria-hidden="true" /> แก้เลข core
        </button>
      )}

      {target && (
        <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={`${target.line.contractNo} · ${target.line.companyName}`} title="ระบุเลข core">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-divider bg-brand-purple-soft px-6 py-3 text-sm">
            <p className="min-w-0 break-words">
              <span className="text-ink-muted">เส้นทาง </span>
              <span className="font-medium text-primary">{target.route}</span>
            </p>
            <Link href={`/fiber/${target.segmentId}`} className={cn(focus, "inline-flex items-center gap-0.5 rounded-sm font-medium whitespace-nowrap text-primary hover:underline")}>
              ดูเส้นทาง <ChevronRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>
          {open && <AssignForm key={target.line.lineItemId} segmentId={target.segmentId} line={target.line} cells={target.cells} onDone={() => setOpen(false)} />}
        </SidePanel>
      )}
    </div>
  );
}
