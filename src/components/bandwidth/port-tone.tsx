import type { PortCounts } from "@/lib/bandwidth/load";
import type { PortState } from "@/lib/bandwidth/port-state";
import { cn } from "@/lib/utils";

/** สีช่อง port ตามสถานะ — ชุดเดียวกับช่อง core: น้ำเงินเข้ม = บริษัทใช้งาน (CUSTOMER/OTHER ป้ายเดียวกันจึงสีเดียวกัน), เขียวอมฟ้า = กฟภ., ม่วง = จอง เท่านั้น, แดง = ชำรุด, ขาว = ว่าง */
export const PORT_CELL: Record<PortState, string> = {
  CUSTOMER: "border-primary bg-primary text-white",
  PEA: "border-svc-wl bg-svc-wl text-white",
  OTHER: "border-primary bg-primary text-white",
  RESERVED: "border-brand-purple bg-brand-purple-tint text-primary",
  FAULTY: "border-danger bg-danger text-white",
  FREE: "border-input bg-surface text-ink",
};

/** กรอบเหลือง "port ของเส้นทางนี้" (เหลืองปุ่มหลัก ไม่ใช่ทองของสถานะ "รอ") — สีพื้นยังเป็นสีสถานะตามมาตรฐาน กรอบบอกแค่ว่าเป็นของเส้นทางที่เปิดอยู่ */
export const ROUTE_FRAME = "ring-[3px] ring-button-gold ring-offset-2 ring-offset-card";

export const PORT_DOT: Record<PortState, string> = {
  CUSTOMER: "bg-primary",
  PEA: "bg-svc-wl",
  OTHER: "bg-primary",
  RESERVED: "bg-brand-purple",
  FAULTY: "bg-danger",
  FREE: "border border-ink-subtle/50 bg-surface",
};

export const portSummary = (c: PortCounts) =>
  [`บริษัท ${c.customer}`, c.pea ? `ระบบงาน กฟภ. ${c.pea}` : "", c.other ? `อื่น ๆ ${c.other}` : "", c.reserved ? `จอง ${c.reserved}` : "", c.faulty ? `ชำรุด ${c.faulty}` : "", `ว่าง ${c.free}`, `จาก ${c.total} port`]
    .filter(Boolean)
    .join(" · ");

/** แถบสัดส่วนการใช้ port (ส่วนที่เหลือ = ว่าง) */
export function PortBar({ counts, className }: { counts: PortCounts; className?: string }) {
  const total = Math.max(counts.total, 1);
  const parts = [
    ["CUSTOMER", counts.customer],
    ["PEA", counts.pea],
    ["OTHER", counts.other],
    ["RESERVED", counts.reserved],
    ["FAULTY", counts.faulty],
  ] as const;
  return (
    <div role="img" aria-label={portSummary(counts)} className={cn("flex h-2 overflow-hidden rounded-full bg-input", className)}>
      {parts.map(([k, n]) => n > 0 && <span key={k} className={PORT_DOT[k]} style={{ width: `${Math.min(100, (n / total) * 100)}%` }} />)}
    </div>
  );
}
