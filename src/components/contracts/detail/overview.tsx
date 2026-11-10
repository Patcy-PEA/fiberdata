import { ChevronRight, Mail, Phone } from "lucide-react";
import Link from "next/link";
import { RegionBadge } from "@/components/customers/badges";
import { D } from "@/lib/billing";
import type { ContractDetail, SegmentUse } from "@/lib/contracts/load-detail";
import { CABLE_LABEL, CORE_STATUS_LABEL, GUARANTEE_TYPE_LABEL } from "@/lib/contracts/labels";
import { CONTACT_ROLE_LABEL } from "@/lib/customers/labels";
import { formatDateTimeBE, formatDmyBE } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Baht, Empty, EmptyState, Info, pill, Section } from "./bits";

export function ContractInfo({ c }: { c: ContractDetail }) {
  const pct = D(c.lateInterestRate).times(100).toDecimalPlaces(2).toString();
  return (
    <Section id="info-title" title="ข้อมูลสัญญา">
      <dl className="grid gap-x-6 gap-y-4 px-5 py-5 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
        <Info label="เลขที่สัญญา">{c.contractNo}</Info>
        <Info label="วันที่ลงนาม">{c.signedDate ? <span className="tabular-nums">{formatDmyBE(c.signedDate)}</span> : <Empty />}</Info>
        <Info label="ต่ออายุอัตโนมัติ">ครั้งละ {c.autoRenewYears} ปี</Info>
        <Info label="วันเริ่มสัญญา">{c.startDate ? <span className="tabular-nums">{formatDmyBE(c.startDate)}</span> : <Empty />}</Info>
        <Info label="วันสิ้นสุดสัญญา">{c.endDate ? <span className="tabular-nums">{formatDmyBE(c.endDate)}</span> : <Empty />}</Info>
        <Info label="เขต">
          {c.regions.length ? (
            <span className="flex flex-wrap gap-1.5">
              {c.regions.map((r) => (
                <RegionBadge key={r.code} region={r} />
              ))}
            </span>
          ) : (
            <Empty />
          )}
        </Info>
        <Info label="ระยะเวลาชำระ">{c.paymentDays} วัน นับจากรับใบแจ้งหนี้</Info>
        <Info label="ดอกเบี้ยผิดนัดชำระ">{pct}% ต่อปี (คิดรายวัน)</Info>
        <Info label="หลักประกัน">
          {c.guaranteeAmount ? (
            <>
              <Baht value={c.guaranteeAmount} />
              {c.guaranteeType && <span className="text-ink-muted"> · {GUARANTEE_TYPE_LABEL[c.guaranteeType]}</span>}
            </>
          ) : (
            <Empty />
          )}
        </Info>
        {c.note && (
          <Info label="หมายเหตุ" className="sm:col-span-2 lg:col-span-3">
            <span className="whitespace-pre-line">{c.note}</span>
          </Info>
        )}
      </dl>
      <p className="border-t border-divider px-5 py-3 text-sm text-ink-subtle sm:px-6">
        บันทึกเมื่อ {formatDateTimeBE(c.createdAt)} · แก้ไขล่าสุด {formatDateTimeBE(c.updatedAt)}
      </p>
    </Section>
  );
}

/** ผู้ลงนาม/พยานไม่แสดง (เหมือนหน้าลูกค้า) */
export function Party({ c }: { c: ContractDetail }) {
  const contacts = c.customer.contacts.filter((x) => x.role !== "SIGNATORY" && x.role !== "WITNESS");
  return (
    <Section id="party-title" title="คู่สัญญา">
      <Link
        href={`/customers/${c.customer.id}`}
        className="group flex items-center gap-3 border-b border-divider px-5 py-4 outline-none hover:bg-brand-purple-soft focus-visible:bg-brand-purple-soft focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <div className="min-w-0 flex-1">
          <p className="font-semibold break-words text-primary">{c.customer.companyName}</p>
          <p className="text-sm text-ink-muted">ดูข้อมูลลูกค้าและสัญญาอื่นของบริษัทนี้</p>
        </div>
        <ChevronRight className="size-5 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
      </Link>
      <h3 className="px-5 pt-4 pb-1 text-sm font-medium text-ink-muted">ผู้ประสานงาน</h3>
      {contacts.length === 0 ? (
        <p className="px-5 pb-5 text-sm text-ink-subtle">ยังไม่มีผู้ประสานงาน</p>
      ) : (
        <ul className="divide-y divide-divider pb-1">
          {contacts.map((p) => (
            <li key={p.id} className="px-5 py-3">
              <p className="font-medium">
                {p.name} <span className="text-sm font-normal text-ink-muted">· {CONTACT_ROLE_LABEL[p.role as keyof typeof CONTACT_ROLE_LABEL]}</span>
              </p>
              <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-muted">
                {p.phone && (
                  <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1.5 tabular-nums hover:text-primary">
                    <Phone className="size-3.5" aria-hidden="true" /> {p.phone}
                  </a>
                )}
                {p.email && (
                  <a href={`mailto:${p.email}`} className="inline-flex min-w-0 items-center gap-1.5 break-all hover:text-primary">
                    <Mail className="size-3.5 shrink-0" aria-hidden="true" /> {p.email}
                  </a>
                )}
                {!p.phone && !p.email && <span className="text-ink-subtle">ไม่มีข้อมูลติดต่อ</span>}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

const CORE_TONE: Record<string, string> = {
  IN_USE: "bg-primary text-white",
  PENDING: "bg-brand-gold/15 text-primary ring-1 ring-brand-gold ring-inset",
  RESERVED: "bg-brand-purple-tint text-primary",
  FAULTY: "bg-danger/10 text-danger",
  PEA_INTERNAL: "bg-svc-site/15 text-primary",
  FREE: "bg-divider text-ink-muted",
};

function CoreSummary({ s }: { s: SegmentUse }) {
  const numbered = s.assignments.filter((a) => a.coreNumber != null);
  const pending = s.assignments.filter((a) => a.status === "PENDING" && a.coreNumber == null).length;
  // ไม่มีข้อมูลสถานะ core จริง → แสดงหมายเลขตามสัญญา
  if (!numbered.length && !pending) {
    return s.coreNumbers.length ? (
      <p className="text-sm text-ink-muted">
        core ตามสัญญา <span className="text-ink tabular-nums">{s.coreNumbers.join(", ")}</span>
      </p>
    ) : null;
  }
  return (
    <div className="flex flex-wrap items-center gap-1">
      {numbered.map((a) => (
        <span
          key={`${a.coreNumber}-${a.status}`}
          title={`core ${a.coreNumber} · ${CORE_STATUS_LABEL[a.status as keyof typeof CORE_STATUS_LABEL]}`}
          className={cn("inline-flex size-7 items-center justify-center rounded-md text-xs font-semibold tabular-nums", CORE_TONE[a.status])}
        >
          {a.coreNumber}
        </span>
      ))}
      {pending > 0 && <span className={cn(pill, CORE_TONE.PENDING)}>รอระบุ {pending} core</span>}
    </div>
  );
}

export function Segments({ rows }: { rows: SegmentUse[] }) {
  return (
    <Section id="segments-title" title="ช่วงสายและ core ที่เกี่ยวข้อง" subtitle="ตามรายการบริการของการแก้ไขครั้งล่าสุด">
      {rows.length === 0 ? (
        <EmptyState>สัญญานี้ไม่มีรายการบริการที่ผูกกับช่วงสาย Fiber</EmptyState>
      ) : (
        <ul className="divide-y divide-divider">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-start gap-x-4 gap-y-2 px-5 py-4">
              <div className="min-w-0 flex-1 basis-64 space-y-1.5">
                <p className="font-medium break-words">
                  {s.nodeA} <span className="text-ink-subtle">→</span> {s.nodeB}
                </p>
                <p className="text-sm text-ink-muted">
                  {[s.cableType && CABLE_LABEL[s.cableType as keyof typeof CABLE_LABEL], s.fiberStandard, `${Number(s.distanceKm).toLocaleString("en-US", { maximumFractionDigits: 3 })} km`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <CoreSummary s={s} />
              </div>
              <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:flex-col sm:items-end sm:text-right">
                {s.region && <RegionBadge region={s.region} />}
                <p className="text-sm tabular-nums">
                  <span className="font-semibold text-primary">{s.cores}</span>
                  <span className="text-ink-muted"> / {s.totalCores} core</span>
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
