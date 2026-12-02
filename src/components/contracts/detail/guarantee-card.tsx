import { formatBaht } from "@/lib/billing";
import { guaranteeState, type GuaranteeState } from "@/lib/contracts/guarantee";
import { GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import type { GuaranteeRow } from "@/lib/contracts/load-detail";
import { formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Section } from "./bits";

const STATE: Record<GuaranteeState, { label: (left: number) => string; cls: string }> = {
  EXPIRED: { label: () => "หมดอายุแล้ว", cls: "bg-danger/10 text-danger" },
  EXPIRING: { label: (n) => `เหลือ ${n} วัน`, cls: "bg-brand-gold/20 text-primary" },
  OK: { label: () => "ยังมีผล", cls: "bg-success/10 text-success" },
};

/** ไฟล์รายละเอียดของหลักประกันรายการหนึ่ง (กดเปิดดู) */
export function GuaranteeFileLinks({ files }: { files: { id: string; fileName: string; key: string }[] }) {
  if (!files.length) return <span className="text-ink-subtle">ไม่มีไฟล์</span>;
  return (
    <ul className="flex flex-col gap-1">
      {files.map((f) => (
        <li key={f.id} className="min-w-0">
          <a
            href={`/api/uploads/${f.key}`}
            target="_blank"
            rel="noreferrer"
            className="break-all text-primary underline decoration-brand-purple/40 underline-offset-4 outline-none hover:text-brand-purple focus-visible:ring-2 focus-visible:ring-ring"
          >
            {f.fileName}
          </a>
        </li>
      ))}
    </ul>
  );
}

/** หลักประกันของฉบับที่เลือก — แต่ละรายการกดเพื่อดูรายละเอียด (วันมีผล ระยะเวลา หมายเหตุ) พร้อมสถานะวันหมดอายุ */
export function GuaranteeCard({ items, total, fileCount, today }: { items: GuaranteeRow[]; total: string | null; fileCount: number; today: string }) {
  if (!items.length) return null;
  return (
    <Section
      id="guarantee-title"
      title="หลักประกัน"
      subtitle={fileCount ? `ไฟล์หลักประกัน ${fileCount} ไฟล์ — ดูที่ “ไฟล์สัญญา”` : undefined}
      actions={
        total && (
          <p className="text-sm text-ink-muted">
            รวม <span className="text-lg font-semibold text-primary tabular-nums">{formatBaht(total)}</span> บาท
          </p>
        )
      }
    >
      <ul className="divide-y divide-divider">
        {items.map((g) => {
          const { state, left } = guaranteeState(today, g.validTo);
          const st = STATE[state];
          const days = g.validTo ? Math.round((Date.parse(g.validTo) - Date.parse(g.validFrom)) / 86_400_000) + 1 : null;
          return (
            <li key={g.id}>
              <details className="group">
                <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3.5 outline-none hover:bg-brand-purple-soft/40 focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{GUARANTEE_TYPE_LABEL[g.type]}</p>
                    <p className="text-sm text-ink-muted">
                      มีผล {formatDmyBE(g.validFrom)} – {g.validTo ? formatDmyBE(g.validTo) : "ไม่มีวันหมดอายุ"}
                    </p>
                  </div>
                  <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", st.cls)}>{g.validTo ? st.label(left) : "ไม่มีวันหมดอายุ"}</span>
                  <p className="font-semibold tabular-nums">{formatBaht(g.amount)} บาท</p>
                  <span aria-hidden="true" className="text-ink-muted transition-transform group-open:rotate-180">
                    ▾
                  </span>
                </summary>
                <dl className="grid gap-x-6 gap-y-2 bg-surface px-5 py-4 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-ink-muted">ประเภท</dt>
                    <dd>{GUARANTEE_TYPE_LABEL[g.type]}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">จำนวนเงิน</dt>
                    <dd className="tabular-nums">{formatBaht(g.amount)} บาท (ไม่รวม VAT)</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">มีผลตั้งแต่</dt>
                    <dd>{formatDmyBE(g.validFrom)}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">ถึงวันที่</dt>
                    <dd>{g.validTo ? formatDmyBE(g.validTo) : "ไม่มีวันหมดอายุ"}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">ระยะเวลา</dt>
                    <dd className="tabular-nums">{days === null ? "ไม่มีกำหนด" : `${days.toLocaleString("th-TH")} วัน`}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">สถานะ</dt>
                    <dd>{g.validTo ? st.label(left) : "ไม่มีวันหมดอายุ"}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-ink-muted">หมายเหตุ</dt>
                    <dd className="break-words">{g.note || "—"}</dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="text-ink-muted">ไฟล์รายละเอียด</dt>
                    <dd>
                      <GuaranteeFileLinks files={g.files} />
                    </dd>
                  </div>
                </dl>
              </details>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
