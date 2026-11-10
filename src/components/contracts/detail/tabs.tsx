import Link from "next/link";
import { cn } from "@/lib/utils";

export const TABS = [
  { key: "overview", label: "ภาพรวม" },
  { key: "services", label: "รายการบริการ" },
  { key: "revisions", label: "ข้อตกลงแก้ไข" },
  { key: "schedule", label: "ตารางค่าบริการ" },
  { key: "guarantee", label: "หลักประกัน" },
  { key: "documents", label: "เอกสาร" },
  { key: "history", label: "ประวัติ" },
] as const;

export type TabKey = (typeof TABS)[number]["key"];

export const toTab = (v: string | undefined): TabKey => (TABS.some((t) => t.key === v) ? (v as TabKey) : "overview");

/** แท็บเป็นลิงก์ (?tab=) — แชร์ลิงก์ตรงแท็บได้ ไม่ต้องใช้ JS */
export function TabNav({ id, active, counts }: { id: string; active: TabKey; counts: Partial<Record<TabKey, number>> }) {
  return (
    <nav aria-label="ส่วนของสัญญา" className="-mx-1 overflow-x-auto border-b border-border [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <ul className="flex min-w-max gap-1 px-1">
        {TABS.map((t) => {
          const on = t.key === active;
          return (
            <li key={t.key}>
              <Link
                href={t.key === "overview" ? `/contracts/${id}` : `/contracts/${id}?tab=${t.key}`}
                scroll={false}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative flex min-h-11 items-center gap-1.5 rounded-t-control px-3.5 text-sm font-medium whitespace-nowrap outline-none hover:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                  on ? "text-primary after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary" : "text-ink-muted",
                )}
              >
                {t.label}
                {counts[t.key] != null && (
                  <span className={cn("rounded-full px-1.5 text-xs tabular-nums", on ? "bg-primary text-white" : "bg-divider text-ink-muted")}>{counts[t.key]}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
