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
export function StatCards({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s, i) => (
        <div key={s.label} className={cn("rounded-card border px-5 py-3.5 shadow-card", TONES[i % TONES.length])}>
          <dt className="mb-1 text-sm font-medium">{s.label}</dt>
          <dd className="text-2xl leading-tight font-semibold text-primary tabular-nums">
            {s.value}
            <span className="block text-sm font-normal text-ink-muted">{s.unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
