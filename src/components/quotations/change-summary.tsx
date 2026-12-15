import { ArrowRight, GitCompare } from "lucide-react";
import Link from "next/link";
import { D, formatBaht } from "@/lib/billing";
import { SERVICE_TYPE_LABEL } from "@/lib/contracts/labels";
import type { DiffLine, ServiceDiff } from "@/lib/quotations/diff";
import { cn } from "@/lib/utils";
import type { ServiceType } from "@/generated/prisma/enums";

const UNIT: Record<string, string> = { DARK_FIBER: "Core", SUBMARINE: "Core", OPGW: "Core", WAVELENGTH: "ความยาวคลื่น", BANDWIDTH: "Mbps", SITE: "ตู้", CONDUIT: "ท่อย่อย" };
const route = (l: DiffLine) => (l.destination ? `${l.origin} → ${l.destination}` : l.origin);
const typeName = (l: DiffLine) => SERVICE_TYPE_LABEL[l.serviceType as ServiceType] ?? l.serviceType;

const COLS = "grid grid-cols-[auto_minmax(0,1fr)_auto] gap-x-3 sm:grid-cols-[76px_120px_minmax(0,1fr)_150px_150px_110px] sm:gap-x-4";

const TAG = {
  add: { label: "เพิ่มใหม่", cls: "bg-success/10 text-success" },
  remove: { label: "ยกเลิก", cls: "bg-danger/10 text-danger" },
  change: { label: "แก้ไข", cls: "bg-brand-purple-soft text-primary" },
} as const;

type Row = { kind: keyof typeof TAG; before: DiffLine | null; after: DiffLine | null };

const rowsOf = (d: ServiceDiff): Row[] => [
  ...d.changed.map((c) => ({ kind: "change" as const, before: c.before, after: c.after })),
  ...d.added.map((l) => ({ kind: "add" as const, before: null, after: l })),
  ...d.removed.map((l) => ({ kind: "remove" as const, before: l, after: null })),
];

function Cell({ l }: { l: DiffLine | null }) {
  if (!l) return <span className="text-ink-subtle">—</span>;
  return (
    <span className="block tabular-nums">
      <span className="block">
        {D(l.quantity || 0).toString()} {UNIT[l.serviceType] ?? ""}
      </span>
      <span className="block text-ink-muted">{formatBaht(l.amount)} บาท</span>
    </span>
  );
}

/** สรุปสิ่งที่เปลี่ยนจากบริการปัจจุบันของสัญญาเดิม → รายการในใบเสนอ (ไว้ตรวจกับหนังสือ มท.) */
export function ChangeSummary({ rows, contractNo, contractId, baseLabel }: { rows: { title: string | null; against: string | null; diff: ServiceDiff }[]; contractNo: string; contractId: string; baseLabel: string }) {
  return (
    <section aria-labelledby="q-change" className="rounded-card border border-border bg-card px-5 py-4 shadow-card sm:px-6">
      <h2 id="q-change" className="flex items-center gap-2 text-lg font-semibold">
        <GitCompare className="size-5 text-primary" aria-hidden="true" /> สรุปรายการที่มีการเปลี่ยนแปลง
      </h2>
      <p className="mt-1 text-sm text-ink-muted">เทียบรายการบริการในใบเสนอ กับบริการปัจจุบันของสัญญา{" "}
        <Link href={`/contracts/${contractId}`} className="font-medium text-primary underline-offset-2 hover:underline">
          {contractNo}
        </Link>{" "}
        ({baseLabel})
      </p>

      <div className="mt-4 flex flex-col gap-6">
        {rows.map(({ title, against, diff }, i) => {
          const delta = D(diff.delta);
          const list = rowsOf(diff);
          const adj = D(diff.adjustment);
          return (
            <div key={i} className="flex flex-col gap-3">
              {title && <h3 className="font-semibold">{title}{against ? <span className="font-normal text-ink-muted"> · เทียบกับ{against}</span> : null}</h3>}

              {/* ยอดรวมต่อเดือน เดิม → ใหม่ */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl bg-[color-mix(in_oklch,var(--color-ink),white_96%)] px-4 py-3">
                <div>
                  <p className="text-xs text-ink-muted">{against ? `ค่าบริการต่อเดือนของ${against}` : "ค่าบริการต่อเดือนเดิม"}</p>
                  <p className="tabular-nums text-lg">{formatBaht(diff.beforeTotal)}</p>
                </div>
                <ArrowRight className="size-5 text-ink-subtle" aria-hidden="true" />
                <div>
                  <p className="text-xs text-ink-muted">ตามใบเสนอ</p>
                  <p className="tabular-nums text-lg font-semibold text-primary">{formatBaht(diff.afterTotal)}</p>
                </div>
                {!delta.eq(0) && (
                  <p className={cn("ml-auto rounded-full px-3 py-1 text-sm font-semibold tabular-nums", delta.gt(0) ? "bg-danger/10 text-danger" : "bg-success/10 text-success")}>
                    {delta.gt(0) ? "เพิ่มขึ้น" : "ลดลง"} {formatBaht(delta.abs().toString())} บาท/เดือน
                  </p>
                )}
              </div>

              {list.length === 0 ? (
                <p className="text-sm text-ink-muted">รายการที่ไม่เปลี่ยนแปลง ({diff.unchanged} รายการ)</p>
              ) : (
                <div className="overflow-hidden rounded-control border border-border text-sm">
                  <div className={cn(COLS, "hidden border-b border-divider bg-[color-mix(in_oklch,var(--color-ink),white_95%)] px-3 py-2 font-medium text-ink-muted sm:grid")}>
                    <span>การเปลี่ยน</span>
                    <span>ประเภทบริการ</span>
                    <span>ชื่อสถานที่ / เส้นทาง</span>
                    <span>เดิม</span>
                    <span>ใหม่</span>
                    <span className="text-right">ส่วนต่าง/เดือน</span>
                  </div>
                  <ul className="divide-y divide-divider">
                    {list.map((r, j) => {
                      const d = D(r.after?.amount || 0).minus(D(r.before?.amount || 0));
                      const l = (r.after ?? r.before)!;
                      return (
                        <li key={j} className={cn(COLS, "items-center px-3 py-2.5", r.kind === "remove" && "bg-danger/[0.03]")}>
                          <span className={cn("inline-flex h-6 w-fit items-center rounded-full px-2.5 text-xs font-medium whitespace-nowrap", TAG[r.kind].cls)}>{TAG[r.kind].label}</span>
                          <span className="hidden sm:block">{typeName(l)}</span>
                          <span className="min-w-0">
                            <span className="block break-words font-medium">{route(l)}</span>
                            <span className="block text-xs text-ink-muted sm:hidden">{typeName(l)}</span>
                          </span>
                          <span className="hidden sm:block">
                            <Cell l={r.before} />
                          </span>
                          <span className="hidden sm:block">
                            <Cell l={r.after} />
                          </span>
                          <span className={cn("text-right tabular-nums font-semibold", d.gt(0) ? "text-danger" : d.lt(0) ? "text-success" : "text-ink-muted")}>
                            {d.eq(0) ? "—" : `${d.gt(0) ? "+" : "−"}${formatBaht(d.abs().toString())}`}
                          </span>
                        </li>
                      );
                    })}
                    {!adj.eq(0) && (
                      <li className={cn(COLS, "items-center px-3 py-2.5")}>
                        <span className="inline-flex h-6 w-fit items-center rounded-full bg-brand-purple-soft px-2.5 text-xs font-medium whitespace-nowrap text-primary">แก้ไข</span>
                        <span className="min-w-0 sm:col-span-4">
                          <span className="block font-medium">ค่าบริการขั้นต่ำ Dark Fiber (ADSS)</span>
                          <span className="block text-xs text-ink-muted">ปรับตามระยะทางรวมที่เปลี่ยนไป</span>
                        </span>
                        <span className={cn("text-right tabular-nums font-semibold", adj.gt(0) ? "text-danger" : "text-success")}>
                          {adj.gt(0) ? "+" : "−"}
                          {formatBaht(adj.abs().toString())}
                        </span>
                      </li>
                    )}
                  </ul>
                </div>
              )}
              {diff.unchanged > 0 && list.length > 0 && <p className="text-sm text-ink-muted">รายการอื่นเหมือนเดิม {diff.unchanged} รายการ</p>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
