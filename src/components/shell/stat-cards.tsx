import { cn } from "@/lib/utils";

/** สีการ์ดสรุป — พาสเทลวนตามลำดับ (เขียนเต็มเพื่อให้ Tailwind สแกนเจอ) */
const TONES = [
  "border-pastel-purple-bar bg-card [&_dt]:text-pastel-purple-ink",
  "border-pastel-blue-bar bg-card [&_dt]:text-pastel-blue-ink",
  "border-pastel-green-bar bg-card [&_dt]:text-pastel-green-ink",
  "border-pastel-yellow-bar bg-card [&_dt]:text-pastel-yellow-ink",
];

export type Stat = { label: string; value: string; unit: string };

/** การ์ดสรุปบนหัวรายการ (Fiber / Bandwidth / สัญญา) — ตัวเลขใหญ่ หน่วยอยู่บรรทัดล่าง */
export function StatCards({ stats, compact = false }: { stats: Stat[]; /** การ์ดเล็ก: ตัวเลขเล็กลง ข้อความยาวตัดด้วย … */ compact?: boolean }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s, i) => (
        <div key={s.label} className={cn("min-w-0 rounded-card border shadow-card", compact ? "px-4 py-2.5" : "px-5 py-3.5", TONES[i % TONES.length])}>
          <dt className={cn("font-medium", compact ? "mb-0.5 text-[13px]" : "mb-1 text-sm")}>{s.label}</dt>
          <dd className={cn("leading-tight font-semibold text-primary tabular-nums", compact ? "text-lg" : "text-2xl")}>
            <span className={cn(compact && "block truncate")} title={compact ? s.value : undefined}>
              {s.value}
            </span>
            <span className={cn("block font-normal text-ink-muted", compact ? "text-[13px]" : "text-sm")}>{s.unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
