"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Field, inputCls } from "@/components/customers/form-bits";
import { panelBody, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import type { ReservationKind, ReservationStatus } from "@/generated/prisma/enums";
import { RESERVATION_KIND_LABEL, RESERVATION_STATUS_LABEL } from "@/lib/reservations/labels";
import type { ReservationRow } from "@/lib/reservations/load";
import { cn } from "@/lib/utils";
import { ReservationCard } from "./reservation-card";

type Filter = ReservationStatus | "ALL";
const FILTERS: Filter[] = ["ALL", "OPEN", "LINKED", "CANCELLED"];
const filterLabel = (f: Filter) => (f === "ALL" ? "ทั้งหมด" : RESERVATION_STATUS_LABEL[f]);

/** ปุ่ม "การจอง (n)" + แผงรายการจองของฝั่งนั้น — เปิดเองเมื่อ URL มี ?reservations=1 (ลิงก์จากการแจ้งเตือน) */
export function ReservationsPanel({
  kind,
  rows,
  customers,
  canEdit,
}: {
  kind: ReservationKind;
  rows: ReservationRow[];
  customers: { id: string; companyName: string }[];
  canEdit: boolean;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const wanted = params.get("reservations") === "1";
  const [open, setOpen] = useState(wanted);
  // ลิงก์จากการแจ้งเตือนมาหน้าเดิม (client navigation) — param โผล่ขณะ mount อยู่แล้วก็เปิดแผง
  const [prevWanted, setPrevWanted] = useState(wanted);
  if (wanted !== prevWanted) {
    setPrevWanted(wanted);
    if (wanted) setOpen(true);
  }
  const close = () => {
    setOpen(false);
    if (!wanted) return;
    const rest = new URLSearchParams(params.toString());
    rest.delete("reservations");
    const q = rest.toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  };
  const [filter, setFilter] = useState<Filter>("OPEN");
  const openCount = rows.filter((r) => r.status === "OPEN").length;
  const shown = filter === "ALL" ? rows : rows.filter((r) => r.status === filter);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ variant: "outline", size: "lg" })}>
        การจอง ({openCount})
      </button>
      <SidePanel open={open} onClose={close} title={`การจอง${RESERVATION_KIND_LABEL[kind]}`}>
        <div className={panelBody}>
          <Field id="reservation-status" label="สถานะ">
            <select id="reservation-status" value={filter} onChange={(e) => setFilter(e.target.value as Filter)} className={cn(inputCls, "h-11 pr-8")}>
              {FILTERS.map((f) => (
                <option key={f} value={f}>
                  {filterLabel(f)}
                </option>
              ))}
            </select>
          </Field>
          {shown.length === 0 ? (
            <p className="rounded-control border border-dashed border-border px-4 py-8 text-center text-sm text-ink-muted">ไม่มีการจองในสถานะนี้</p>
          ) : (
            shown.map((r) => <ReservationCard key={r.id} row={r} customers={customers} canEdit={canEdit} />)
          )}
        </div>
      </SidePanel>
    </>
  );
}
