"use client";

import { ArrowLeft, Link2, Search } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { inputCls } from "@/components/customers/form-bits";
import { SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import type { ReservationKind } from "@/generated/prisma/enums";
import { RESERVATION_KIND_LABEL } from "@/lib/reservations/labels";
import type { ReservationRow } from "@/lib/reservations/load";
import { cn } from "@/lib/utils";
import { isActive, ReservationCard, StatusBadge } from "./reservation-card";

/**
 * แท็บ: ทั้งหมด (ค่าเริ่มต้น) = ใบที่ยังถือ core/port; รอ กบข. ยืนยันจอง = งานของ กบข.; รอผูกสัญญา แยกเป็น ใช้งานอยู่ (observed) / จอง (ยืนยันแล้ว) — งานของ กบท.
 * ใบที่ผูกสัญญาแล้ว/ยกเลิก/ภายในที่ยืนยันแล้วไม่แสดง — ประวัติอยู่ใน audit log
 */
const waitContract = (r: ReservationRow) => r.status === "CONFIRMED" && r.orgKind === "EXTERNAL" && !r.noContract && isActive(r);
const TABS = [
  { key: "ALL", label: "ทั้งหมด", match: (r: ReservationRow) => isActive(r) && !r.noContract },
  { key: "WAIT_CONFIRM", label: "รอ กบข. ยืนยันจอง", match: (r: ReservationRow) => r.status === "OPEN" },
  { key: "WAIT_RESERVE_CONTRACT", label: "รอเชื่อมต่อใช้งาน", match: (r: ReservationRow) => waitContract(r) && !r.observed },
  { key: "WAIT_USE_CONTRACT", label: "ใช้งานอยู่ รอผูกสัญญา", match: (r: ReservationRow) => waitContract(r) && r.observed },
] as const;
type TabKey = (typeof TABS)[number]["key"];

/** จองค้างนานกว่านี้ (วัน) ขึ้นสีเตือนให้ตาม */
const STALE_DAYS = 30;
const DAY = 86_400_000;

/** "core 1, 2 · ต้นทาง → ปลายทาง" จาก label รายการ ("core 1 · ต้นทาง → ปลายทาง") */
function itemsSummary(r: ReservationRow) {
  if (!r.items.length) return r.contract ? `สัญญา ${r.contract.contractNo}` : "ไม่มีรายการที่จองอยู่";
  const heads = r.items.map((i) => i.label.split(" · ")[0]);
  const word = heads[0].split(" ")[0];
  const places = [...new Set(r.items.map((i) => i.label.split(" · ").slice(1).join(" · ")))];
  return `${word} ${heads.map((h) => h.slice(word.length + 1)).join(", ")} · ${places[0]}${places.length > 1 ? ` (+${places.length - 1} แห่ง)` : ""}`;
}

/** ปุ่ม "รอดำเนินการ (n)" + หน้าต่างรายการจองของฝั่งนั้น — เปิดเองเมื่อ URL มี ?reservations=1 (ลิงก์จากการแจ้งเตือน) */
export function ReservationsPanel({
  kind,
  rows,
  customers,
  canEdit,
  mayConfirm,
  viewerId,
}: {
  kind: ReservationKind;
  rows: ReservationRow[];
  customers: { id: string; companyName: string }[];
  canEdit: boolean;
  /** กบข./กดส. — เห็นปุ่มยืนยัน/ไม่รับ ในรายละเอียดใบ */
  mayConfirm: boolean;
  /** ผู้ใช้ปัจจุบัน — แก้ไข/ยกเลิกได้เฉพาะใบที่ตัวเองบันทึก */
  viewerId: string;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const wanted = params.get("reservations") === "1";
  const [open, setOpen] = useState(wanted);
  // ลิงก์จากการแจ้งเตือนมาหน้าเดิม (client navigation) — param โผล่ขณะ mount อยู่แล้วก็เปิดหน้าต่าง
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

  const [tab, setTab] = useState<TabKey>("ALL");
  const [query, setQuery] = useState("");
  const [pickedId, setPickedId] = useState<string | null>(null);
  // จอมือถือ: แสดงทีละหน้า (รายการ → รายละเอียด)
  const [showDetail, setShowDetail] = useState(false);
  // เวลาอ้างอิงนับวันที่จอง (อ่านครั้งเดียวตอนเปิด ไม่ต้องแม่นระดับนาที)
  const [now] = useState(() => Date.now());

  const counts = Object.fromEntries(TABS.map((t) => [t.key, rows.filter(t.match).length])) as Record<TabKey, number>;
  const q = query.trim().toLowerCase();
  const shown = rows
    .filter(TABS.find((t) => t.key === tab)!.match)
    .filter((r) => !q || [r.orgName, r.requesterName, r.reason, ...r.items.map((i) => i.label)].some((s) => s.toLowerCase().includes(q)));
  const picked = shown.find((r) => r.id === pickedId) ?? shown[0] ?? null;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`รอดำเนินการ — ทั้งหมด ${counts.ALL} รายการ (รอ กบข. ยืนยันจอง ${counts.WAIT_CONFIRM}, ใช้งานอยู่ รอผูกสัญญา ${counts.WAIT_USE_CONTRACT}, รอเชื่อมต่อใช้งาน ${counts.WAIT_RESERVE_CONTRACT})`}
        className={buttonVariants({ variant: "outline", size: "lg" })}
      >
        รอดำเนินการ ({counts.ALL})
      </button>
      <SidePanel open={open} onClose={close} title={`รอดำเนินการ ${RESERVATION_KIND_LABEL[kind]}`} wide>
        <div className="flex flex-wrap items-center gap-2 border-b border-divider px-6 py-3">
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="สถานะการจอง">
            {TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                aria-pressed={tab === t.key}
                onClick={() => {
                  setTab(t.key);
                  setShowDetail(false);
                }}
                className={cn(
                  "inline-flex min-h-11 items-center gap-1.5 rounded-control border px-3.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  tab === t.key ? "border-brand-purple bg-brand-purple-soft text-primary" : "border-input bg-surface text-ink-muted hover:border-brand-purple/40",
                )}
              >
                {t.label}
                <span className={cn("tabular-nums", tab === t.key ? "text-primary" : "text-ink")}>{counts[t.key]}</span>
              </button>
            ))}
          </div>
          <label className="relative ml-auto w-full min-w-0 sm:w-72">
            <span className="sr-only">ค้นหาการจอง</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-subtle" aria-hidden="true" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ค้นหาหน่วยงาน / เลข core / เส้นทาง" className={cn(inputCls, "h-11 pl-9")} />
          </label>
        </div>

        <div className="min-h-0 flex-1 md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <ul className={cn("h-full overflow-y-auto border-divider md:border-r", showDetail && "hidden md:block")} aria-label="รายการการจอง">
            {shown.length === 0 && <li className="px-6 py-10 text-center text-sm text-ink-muted">{q ? "ไม่พบการจองที่ตรงกับคำค้น" : "ไม่มีการจองที่ยังจองอยู่"}</li>}
            {shown.map((r) => {
              const days = Math.floor((now - new Date(r.createdAt).getTime()) / DAY);
              const stale = r.status === "OPEN" && days > STALE_DAYS;
              const on = picked?.id === r.id;
              return (
                <li key={r.id} className="border-b border-divider">
                  <button
                    type="button"
                    aria-current={on ? "true" : undefined}
                    onClick={() => {
                      setPickedId(r.id);
                      setShowDetail(true);
                    }}
                    className={cn("flex w-full flex-col gap-0.5 px-6 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset", on ? "bg-brand-purple-soft" : "hover:bg-muted")}
                  >
                    <span className="flex items-start gap-2">
                      <span className="min-w-0 flex-1 font-medium break-words">{r.orgName}</span>
                      <span className={cn("shrink-0 text-xs tabular-nums", stale ? "font-semibold text-danger" : "text-ink-muted")} title={stale ? `จองค้างเกิน ${STALE_DAYS} วัน` : undefined}>
                        {days === 0 ? "วันนี้" : `${days} วัน`}
                      </span>
                    </span>
                    <span className="text-sm break-words text-ink-muted">{itemsSummary(r)}</span>
                    {r.status === "CONFIRMED" && r.suggestions.length > 0 && (
                      <span className="flex items-center gap-1 text-xs font-medium text-ink">
                        <Link2 className="size-3.5 text-brand-gold" aria-hidden="true" /> มีสัญญาแนะนำให้ผูก
                      </span>
                    )}
                    {tab === "ALL" && (
                      <span className="mt-1">
                        <StatusBadge row={r} />
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
            <li className="px-6 py-3 text-xs text-ink-muted">ใบที่ผูกสัญญาหรือยกเลิกแล้วไม่แสดงที่นี่ — ประวัติดูได้ใน audit log</li>
          </ul>

          <div className={cn("h-full overflow-y-auto px-6 py-5", !showDetail && "hidden md:block")}>
            <button type="button" onClick={() => setShowDetail(false)} className={cn(buttonVariants({ variant: "outline" }), "mb-4 md:hidden")}>
              <ArrowLeft className="size-4" aria-hidden="true" /> รายการ
            </button>
            {picked ? (
              <ReservationCard key={picked.id} row={picked} customers={customers} canEdit={canEdit} mayConfirm={mayConfirm} viewerId={viewerId} flat />
            ) : (
              <p className="py-10 text-center text-sm text-ink-muted">เลือกการจองจากรายการ</p>
            )}
          </div>
        </div>
      </SidePanel>
    </>
  );
}
