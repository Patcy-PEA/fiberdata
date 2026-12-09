"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Route } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { NEW_SEGMENT_CORES, type NewRoute } from "@/lib/contracts/routes";
import { cn } from "@/lib/utils";

const CABLE: Record<string, string> = { ADSS: "ADSS", FIG8: "Fig-8", OPGW: "OPGW", SUBMARINE: "Submarine" };
const REGISTRY_LABEL = { FIBER: "Fiber optic", BANDWIDTH: "Bandwidth", CONDUIT: "ท่อร้อยสาย" } as const;

/** สรุปเส้นทางใหม่ก่อนบันทึกสัญญา/ใบเสนอ — กด "ยืนยัน" จึงบันทึกจริง (สัญญาและเส้นทางใหม่ถูกบันทึกพร้อมกัน) */
export function NewRouteDialog({ routes, open, onClose, onConfirm, owner = "สัญญานี้" }: { routes: NewRoute[]; open: boolean; onClose: () => void; onConfirm: () => void; owner?: string }) {
  const registries = (["FIBER", "BANDWIDTH", "CONDUIT"] as const).filter((k) => routes.some((r) => (r.registry ?? "FIBER") === k));
  const hasFiber = registries.includes("FIBER");
  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 supports-backdrop-filter:backdrop-blur-xs" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[85vh] w-[min(520px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-card bg-popover text-sm shadow-menu ring-1 ring-border transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          <div className="flex items-start gap-3 border-b border-divider bg-svc-wl/2 px-5 py-4">
            <span aria-hidden="true" className="flex size-10 shrink-0 items-center justify-center rounded-full bg-svc-wl/30 text-primary">
              <Route className="size-5" />
            </span>
            <div className="min-w-0">
              <Dialog.Title className="text-lg font-semibold text-primary">ระบบจะเพิ่มเส้นทางใหม่ {routes.length} เส้นทาง</Dialog.Title>
              <Dialog.Description className="mt-0.5 text-ink-muted">
                บันทึกใน {registries.map((k) => REGISTRY_LABEL[k]).join(" / ")} พร้อมกับ{owner}
                {hasFiber && ` — core ของเส้นทาง Fiber optic ตั้งต้น ${NEW_SEGMENT_CORES} core ว่าง รอฝ่ายเทคนิคแก้ข้อมูลจริง`}
              </Dialog.Description>
            </div>
          </div>
          <ul className="flex flex-col gap-2 overflow-y-auto px-5 py-4">
            {routes.map((r, i) => (
              <li key={i} className="flex items-center gap-2 rounded-control border border-svc-wl/50 bg-svc-wl/2 px-3 py-2.5">
                <span className="min-w-0 flex-1 break-words text-ink">
                  <span className="font-medium">{r.origin}</span>
                  {r.destination && (
                    <>
                      <span aria-label="ถึง" className="mx-1.5 text-ink-subtle">→</span>
                      <span className="font-medium">{r.destination}</span>
                    </>
                  )}
                </span>
                {r.distanceKm && <span className="shrink-0 text-xs text-ink-muted tabular-nums">{r.distanceKm} km</span>}
                {registries.length > 1 && <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-xs text-ink-muted ring-1 ring-border">{REGISTRY_LABEL[r.registry ?? "FIBER"]}</span>}
                {r.cableType && <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-xs text-ink-muted ring-1 ring-border">{CABLE[r.cableType] ?? r.cableType}</span>}
              </li>
            ))}
          </ul>
          <div className="flex justify-end gap-2 border-t border-divider px-5 py-4">
            <button type="button" onClick={onClose} className={buttonVariants({ variant: "outline", size: "lg" })}>
              กลับไปแก้ไข
            </button>
            <button type="button" onClick={onConfirm} className={cn(buttonVariants({ size: "lg" }))}>
              ยืนยัน
            </button>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
