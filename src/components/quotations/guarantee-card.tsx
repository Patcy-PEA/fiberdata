import { ShieldCheck } from "lucide-react";
import { formatBaht, D } from "@/lib/billing";
import type { GuaranteeSummary } from "@/lib/quotations/guarantee";
import { cn } from "@/lib/utils";

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: "up" | "down" }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1.5">
      <dt className="text-ink-muted">{label}</dt>
      <dd className={cn("tabular-nums", strong && "text-base font-semibold text-primary", tone === "up" && "font-semibold text-danger", tone === "down" && "font-semibold text-success")}>
        {value} <span className="text-sm font-normal text-ink-muted">บาท</span>
      </dd>
    </div>
  );
}

/** สรุปมูลค่าทั้งสัญญาและหลักประกัน 10% ของใบเสนอ — ไว้ตรวจยอดกับหนังสือ มท. (ฟอร์มและหน้ารายละเอียดใช้ร่วมกัน) */
export function GuaranteeCard({ summary, base }: { summary: GuaranteeSummary; base?: { contractNo: string; nextRevisionNo: number } | null }) {
  return (
    <section aria-labelledby="q-guarantee" className="rounded-card border border-border bg-card px-5 py-4 shadow-card sm:px-6">
      <h2 id="q-guarantee" className="flex items-center gap-2 text-lg font-semibold">
        <ShieldCheck className="size-5 text-primary" aria-hidden="true" /> สรุปมูลค่าสัญญาและหลักประกัน
      </h2>
      {!summary.ok ? (
        <p className="mt-2 text-sm text-ink-muted">{summary.reason}</p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-muted">
            {base ? `คำนวณจากทุกครั้งของสัญญา ${base.contractNo} รวมฉบับนี้ (ครั้งที่ ${base.nextRevisionNo}) · ` : "คำนวณจากระยะในใบเสนอจนถึงวันสิ้นสุดสัญญา · "}
            หลักประกัน 10% ของมูลค่าทั้งสัญญา ปัดขึ้นเป็นบาท
          </p>
          <dl className="mt-2 divide-y divide-divider">
            <Row label="มูลค่าทั้งสัญญา (ไม่รวม VAT)" value={formatBaht(summary.totalValue)} />
            <Row label="หลักประกันตามใบเสนอราคานี้" value={formatBaht(summary.required)} strong />
            {base && summary.existing != null && <Row label={`หลักประกันที่สัญญา ${base.contractNo} มีอยู่`} value={formatBaht(summary.existing)} />}
            {base && summary.existing != null && summary.diff != null && !D(summary.diff).eq(0) && (
              <Row label={D(summary.diff).gt(0) ? "ต้องวางเพิ่ม" : "หลักประกันเดิมเกินอยู่"} value={formatBaht(D(summary.diff).abs().toString())} tone={D(summary.diff).gt(0) ? "up" : "down"} />
            )}
          </dl>
          {base && summary.existing == null && <p className="mt-2 text-sm text-ink-muted">สัญญานี้ยังไม่มีข้อมูลหลักประกันในระบบ จึงเทียบส่วนต่างไม่ได้</p>}
        </>
      )}
    </section>
  );
}
