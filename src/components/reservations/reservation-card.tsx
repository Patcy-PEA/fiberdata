"use client";

import Link from "next/link";
import { useState } from "react";
import { cancelReservation, releaseReservationItem, updateReservation } from "@/app/(app)/reservations/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { CORE_CELL } from "@/components/fiber/core-tone";
import { SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { ORG_KIND_LABEL, RESERVATION_STATUS_LABEL } from "@/lib/reservations/labels";
import type { ReservationRow } from "@/lib/reservations/load";
import { cn } from "@/lib/utils";
import { ReservationForm } from "./reservation-form";

type Customers = { id: string; companyName: string }[];

// สีป้ายสถานะ: รอผูกสัญญา = สีของ core "จอง", ผูกแล้ว = สีของ core "ใช้งาน", ยกเลิก = สีของ core "ว่าง"
const STATUS_TONE: Record<ReservationRow["status"], string> = { OPEN: CORE_CELL.RESERVED, LINKED: CORE_CELL.IN_USE, CANCELLED: CORE_CELL.FREE };
const link = "text-primary underline-offset-4 hover:underline";
const outlineLg = buttonVariants({ variant: "outline", size: "lg" });

export function ReservationCard({ row, customers, canEdit }: { row: ReservationRow; customers: Customers; canEdit: boolean }) {
  const [editing, setEditing] = useState(false);
  const editable = canEdit && row.status === "OPEN";

  return (
    <article className="flex flex-col gap-3 rounded-card border border-border bg-card px-4 py-4 shadow-card">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold break-words">{row.orgName}</h3>
          <p className="text-sm text-ink-muted">{ORG_KIND_LABEL[row.orgKind]}</p>
        </div>
        <span className={cn("inline-flex h-6 shrink-0 items-center rounded-full border px-2.5 text-xs font-medium whitespace-nowrap", STATUS_TONE[row.status])}>
          {RESERVATION_STATUS_LABEL[row.status]}
        </span>
      </div>
      <p className="text-sm break-words">
        ผู้ขอ {row.requesterName}
        {row.phone && <span className="text-ink-muted"> · {row.phone}</span>}
      </p>
      <p className="text-sm break-words whitespace-pre-line text-ink-muted">{row.reason}</p>
      {row.contract && (
        <p className="text-sm">
          สัญญา{" "}
          <Link href={`/contracts/${row.contract.id}`} className={cn(link, "font-medium")}>
            {row.contract.contractNo}
          </Link>
        </p>
      )}
      {row.items.length > 0 && (
        <ul className="flex flex-col gap-1 border-t border-divider pt-3 text-sm">
          {row.items.map((it) => (
            <li key={it.id} className="flex items-center justify-between gap-2">
              <Link href={it.href} className={cn(link, "min-w-0 break-words")}>
                {it.label}
              </Link>
              {canEdit && it.open && (
                <ConfirmDelete
                  action={() => releaseReservationItem(row.id, it.id)}
                  title="ปล่อยรายการนี้?"
                  description={`${it.label} จะกลับเป็นว่าง — ประวัติยังอยู่ใน audit log`}
                  trigger="ปล่อย"
                  triggerLabel={`ปล่อย ${it.label}`}
                  confirmLabel="ยืนยันปล่อย"
                  pendingLabel="กำลังปล่อย…"
                  dismissLabel="ปิด"
                  triggerClassName={outlineLg}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      {editable && (
        <div className="flex flex-wrap justify-end gap-2 border-t border-divider pt-3">
          <button type="button" onClick={() => setEditing(true)} className={outlineLg}>
            แก้รายละเอียด
          </button>
          <ConfirmDelete
            action={() => cancelReservation(row.id)}
            title="ยกเลิกการจองนี้?"
            description="รายการที่จองไว้ทั้งหมดจะกลับเป็นว่าง — ประวัติยังอยู่ใน audit log"
            trigger="ยกเลิกการจอง"
            confirmLabel="ยืนยันยกเลิกการจอง"
            pendingLabel="กำลังยกเลิก…"
            dismissLabel="ไม่ยกเลิก"
            triggerClassName={outlineLg}
          />
          <SidePanel open={editing} onClose={() => setEditing(false)} eyebrow={row.orgName} title="แก้รายละเอียดการจอง">
            <ReservationForm
              action={updateReservation.bind(null, row.id)}
              customers={customers}
              initial={{ requesterName: row.requesterName, phone: row.phone, orgKind: row.orgKind, orgName: row.orgName, customerId: row.customerId, reason: row.reason }}
              itemsText={row.items.map((i) => i.label).join(" · ")}
              submitLabel="บันทึก"
              onDone={() => setEditing(false)}
            />
          </SidePanel>
        </div>
      )}
    </article>
  );
}

/** การจองที่ยังรอผูกสัญญา (หน้าสัญญา/เส้นทาง/อุปกรณ์) — title = คำนำหน้าหัวข้อ; ไม่มีแถว → ไม่แสดง */
export function OpenReservationsSection({ rows, customers, canEdit, title = "จองรอผูกสัญญา" }: { rows: ReservationRow[]; customers: Customers; canEdit: boolean; title?: string }) {
  const open = rows.filter((r) => r.status === "OPEN");
  if (open.length === 0) return null;
  return (
    <section aria-labelledby="open-reservations-title" className="flex flex-col gap-3">
      <h2 id="open-reservations-title" className="text-lg font-semibold">
        {title} {open.length} รายการ
      </h2>
      {open.map((r) => (
        <ReservationCard key={r.id} row={r} customers={customers} canEdit={canEdit} />
      ))}
    </section>
  );
}
