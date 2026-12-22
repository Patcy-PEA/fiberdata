/** View model ของหน้ารายละเอียดสัญญา — ฟังก์ชันล้วน (ห้าม import ค่าจาก load-detail ที่เป็น server-only) */
import type { ServiceType } from "@/generated/prisma/enums";
import { buildTimeline, D, formatBaht, sum } from "@/lib/billing";
import type { LineItemRow, PhaseRow, RevisionRow } from "./load-detail";
import { QUANTITY_UNIT_LABEL, SERVICE_ORDER, SERVICE_TYPE_LABEL } from "./labels";

/** ENDED เกิดได้กรณีเดียว: สัญญาถูกยกเลิก */
export type VersionState = "EFFECTIVE" | "NOT_STARTED" | "ENDED";
export type EffectiveVersion = { revisionNo: number; state: VersionState; startsOn: string | null } | null;

const byRevDesc = (a: RevisionRow, b: RevisionRow) => b.revisionNo - a.revisionNo;

export function effectiveVersion(revisions: RevisionRow[], today: string, opts?: { cancelled?: boolean }): EffectiveVersion {
  if (!revisions.length) return null;
  const highest = [...revisions].sort(byRevDesc)[0];
  // สัญญาที่ยกเลิกแล้วไม่มีฉบับที่มีผลอยู่
  if (opts?.cancelled) return { revisionNo: highest.revisionNo, state: "ENDED", startsOn: null };
  // สัญญาต่ออายุอัตโนมัติจนกว่าจะยกเลิก → เลยวันสิ้นสุดแล้ว (หรือข้อมูลช่วงเวลาไม่ครบ) ฉบับสูงสุดยังมีผลอยู่
  const renewed: EffectiveVersion = { revisionNo: highest.revisionNo, state: "EFFECTIVE", startsOn: null };
  let segments;
  try {
    segments = buildTimeline(revisions).segments;
  } catch {
    return renewed;
  }
  const hit = segments.find((s) => s.start <= today && today <= s.end);
  if (hit) return { revisionNo: hit.revisionNo ?? highest.revisionNo, state: "EFFECTIVE", startsOn: null };
  // ยังไม่มีผล = ฉบับสูงสุดมีช่วงที่เริ่มหลังวันนี้ (รวมกรณีมีช่องว่างระหว่างระยะ)
  const upcoming = segments.filter((s) => s.revisionNo === highest.revisionNo && s.start > today).map((s) => s.start).sort();
  if (upcoming.length) return { revisionNo: highest.revisionNo, state: "NOT_STARTED", startsOn: upcoming[0] };
  return renewed;
}

function defaultPhase(phases: PhaseRow[], today: string): PhaseRow | null {
  if (!phases.length) return null;
  const sorted = [...phases].sort((a, b) => a.phaseNo - b.phaseNo);
  const covering = sorted.find((p) => (!p.effectiveStart || p.effectiveStart <= today) && (!p.effectiveEnd || today <= p.effectiveEnd));
  if (covering) return covering;
  const upcoming = sorted.find((p) => p.effectiveStart && p.effectiveStart > today);
  return upcoming ?? sorted[sorted.length - 1];
}

export function pickView(revisions: RevisionRow[], today: string, q: { rev?: string; phase?: string }, opts?: { cancelled?: boolean }) {
  const effective = effectiveVersion(revisions, today, opts);
  const wanted = q.rev != null && q.rev !== "" ? revisions.find((r) => String(r.revisionNo) === q.rev) : undefined;
  const revision = wanted ?? (effective ? (revisions.find((r) => r.revisionNo === effective.revisionNo) ?? null) : null);
  const wantedPhase = q.phase != null && q.phase !== "" ? revision?.phases.find((p) => String(p.phaseNo) === q.phase) : undefined;
  const phase = revision ? (wantedPhase ?? defaultPhase(revision.phases, today)) : null;
  return { revision, phase, isEffective: !!revision && effective?.state === "EFFECTIVE" && revision.revisionNo === effective.revisionNo, effective };
}

/** ค่าบริการ/เดือน "ปัจจุบัน" ของหัวสัญญา: ระยะของฉบับที่มีผลอยู่จริง; ไม่มีฉบับที่มีผล → ระยะที่ pickView เลือกจากฉบับสูงสุด */
export function currentMonthlyTotal(revisions: RevisionRow[], today: string, opts?: { cancelled?: boolean }): string | null {
  return pickView(revisions, today, {}, opts).phase?.monthlyTotal ?? null;
}

export type ServiceGroupKind = "ROUTE" | "WAVELENGTH" | "BANDWIDTH" | "SITE" | "CONDUIT";
export type ServiceRow = { line: LineItemRow; isNew: boolean; href: string };
export type ServiceGroup = {
  no: number;
  serviceType: ServiceType;
  kind: ServiceGroupKind;
  label: string;
  rateLabel: string | null;
  rows: ServiceRow[];
  maintenance: string | null;
  subtotal: string;
};

const KIND: Record<ServiceType, ServiceGroupKind> = {
  DARK_FIBER: "ROUTE",
  OPGW: "ROUTE",
  SUBMARINE: "ROUTE",
  WAVELENGTH: "WAVELENGTH",
  BANDWIDTH: "BANDWIDTH",
  SITE: "SITE",
  CONDUIT: "CONDUIT",
};

const RATE_UNIT: Record<ServiceGroupKind, string> = {
  ROUTE: "core/km",
  WAVELENGTH: "ความยาวคลื่น/km",
  BANDWIDTH: "วงจร/2 Mbps",
  SITE: "สถานที่",
  CONDUIT: "ท่อย่อย/km",
};

const bahtLabel = (v: string) => formatBaht(v).replace(/\.00$/, "");

/**
 * กุญแจเทียบรายการระหว่างครั้ง = ประเภท + ต้นทาง + ปลายทาง (ไม่ใส่ fiberSegmentId โดยตั้งใจ:
 * การผูกช่วงสายภายหลังไม่ควรทำให้รายการเดิมถูกมองเป็น "ใหม่")
 */
export function lineKey(l: LineItemRow): string {
  const norm = (s: string | null) => (s ?? "").trim().toLowerCase();
  return `${l.serviceType}|${norm(l.origin)}|${norm(l.destination)}`;
}

/** รายการใน `lines` ที่ไม่มีคู่ใน `others` — เทียบแบบ multiset (กุญแจเดียวกัน 2 แถว vs 3 แถว → เหลือ 1) */
function unmatched(lines: LineItemRow[], others: LineItemRow[]): LineItemRow[] {
  const left = new Map<string, number>();
  for (const o of others) left.set(lineKey(o), (left.get(lineKey(o)) ?? 0) + 1);
  return lines.filter((l) => {
    const k = lineKey(l);
    const n = left.get(k) ?? 0;
    if (n > 0) {
      left.set(k, n - 1);
      return false;
    }
    return true;
  });
}

export function serviceHref(l: LineItemRow, contractId: string): string {
  switch (KIND[l.serviceType]) {
    case "ROUTE":
    case "WAVELENGTH":
      return l.fiberSegmentId ? `/fiber/${l.fiberSegmentId}` : `/fiber?q=${encodeURIComponent(l.origin)}`;
    case "BANDWIDTH":
      return l.bandwidthRouteId ? `/bandwidth/routes/${l.bandwidthRouteId}` : `/bandwidth?contract=${contractId}`;
    case "SITE":
      return l.siteId ? `/sites/${l.siteId}` : `/sites?q=${encodeURIComponent(l.origin)}`;
    case "CONDUIT":
      return l.conduitRouteId ? `/ducts/${l.conduitRouteId}` : `/ducts?contract=${contractId}`;
  }
}

function rateLabelOf(kind: ServiceGroupKind, lines: LineItemRow[]): string | null {
  // รายการเหมาจ่ายที่ไม่มีอัตรา (เช่น ค่าบำรุงรักษาขั้นต่ำที่บันทึกเป็นรายการ) ไม่นับ — ดูเฉพาะรายการที่มีอัตรา
  const rated = lines.filter((l) => l.rate != null);
  if (!rated.length) return null;
  const first = D(rated[0].rate!);
  if (!rated.every((l) => D(l.rate!).eq(first))) return null;
  return `${bahtLabel(first.toString())} บาท/${RATE_UNIT[kind]}/เดือน`;
}

export function groupServices(phase: PhaseRow, previous: PhaseRow | null, contractId: string): { groups: ServiceGroup[]; total: string } {
  const newIds = previous ? new Set(unmatched(phase.lineItems, previous.lineItems).map((l) => l.id)) : null;
  // หมวดที่มีรายการล่าสุด (lineNo มากสุด) อยู่บนสุด; เสมอกันตามลำดับหมวดมาตรฐาน
  const latest = (t: ServiceType) => Math.max(...phase.lineItems.filter((l) => l.serviceType === t).map((l) => l.lineNo));
  const types = [...new Set(phase.lineItems.map((l) => l.serviceType))].sort((a, b) => latest(b) - latest(a) || SERVICE_ORDER[a] - SERVICE_ORDER[b]);
  const all = sum(phase.lineItems.map((l) => l.monthlyAmount));
  const gap = D(phase.monthlyTotal).minus(all);
  const groups = types.map((serviceType, i): ServiceGroup => {
    const lines = phase.lineItems.filter((l) => l.serviceType === serviceType);
    const kind = KIND[serviceType];
    const maintenance = serviceType === "DARK_FIBER" && gap.gt(0) ? gap.toFixed(2) : null;
    return {
      no: i + 1,
      serviceType,
      kind,
      label: SERVICE_TYPE_LABEL[serviceType],
      rateLabel: rateLabelOf(kind, lines),
      // รายการล่าสุด (lineNo มากสุด) อยู่บนสุด
      rows: [...lines].sort((a, b) => b.lineNo - a.lineNo).map((line) => ({ line, isNew: newIds ? newIds.has(line.id) : false, href: serviceHref(line, contractId) })),
      maintenance,
      subtotal: sum([...lines.map((l) => l.monthlyAmount), maintenance ?? 0]).toFixed(2),
    };
  });
  return { groups, total: D(phase.monthlyTotal).toFixed(2) };
}

export function previousPhase(revisions: RevisionRow[], revisionNo: number, phaseNo: number): PhaseRow | null {
  const cur = revisions.find((r) => r.revisionNo === revisionNo);
  if (!cur) return null;
  if (phaseNo > 1) return cur.phases.find((p) => p.phaseNo === phaseNo - 1) ?? null;
  const lower = revisions.filter((r) => r.revisionNo < revisionNo && r.phases.length).sort(byRevDesc)[0];
  if (!lower) return null;
  return [...lower.phases].sort((a, b) => a.phaseNo - b.phaseNo).at(-1) ?? null;
}

type TypeCount = { serviceType: ServiceType; count: number };

function countByType(lines: LineItemRow[]): TypeCount[] {
  const m = new Map<ServiceType, number>();
  for (const l of lines) m.set(l.serviceType, (m.get(l.serviceType) ?? 0) + 1);
  return [...m.entries()].map(([serviceType, count]) => ({ serviceType, count })).sort((a, b) => SERVICE_ORDER[a.serviceType] - SERVICE_ORDER[b.serviceType]);
}

/** รายการที่จับคู่กันได้ (กุญแจเดียวกัน) แต่จำนวน core / วงจร เปลี่ยน */
export type LineChange = { serviceType: ServiceType; name: string; deltas: { label: string; unit: string; from: number; to: number }[] };

function changedLines(cur: LineItemRow[], prev: LineItemRow[]): LineChange[] {
  const queue = new Map<string, LineItemRow[]>();
  for (const p of prev) queue.set(lineKey(p), [...(queue.get(lineKey(p)) ?? []), p]);
  const out: LineChange[] = [];
  for (const c of cur) {
    const p = queue.get(lineKey(c))?.shift();
    if (!p) continue;
    const deltas: LineChange["deltas"] = [];
    const q0 = Number(p.quantity ?? 0);
    const q1 = Number(c.quantity ?? 0);
    const qUnit = c.quantityUnit ? (QUANTITY_UNIT_LABEL[c.quantityUnit as keyof typeof QUANTITY_UNIT_LABEL] ?? "") : "";
    if (q0 !== q1) deltas.push({ label: c.quantityUnit === "MBPS" ? "ความเร็ว" : "จำนวน", unit: qUnit, from: q0, to: q1 });
    const n0 = p.circuitCount ?? 1;
    const n1 = c.circuitCount ?? 1;
    if (n0 !== n1) deltas.push({ label: "จำนวน", unit: "วงจร", from: n0, to: n1 });
    if (deltas.length) out.push({ serviceType: c.serviceType, name: [c.origin, c.destination].filter(Boolean).join(" → "), deltas });
  }
  return out;
}

export function changeSummary(cur: PhaseRow, prev: PhaseRow | null) {
  if (!prev) return null;
  return {
    added: countByType(unmatched(cur.lineItems, prev.lineItems)),
    removed: countByType(unmatched(prev.lineItems, cur.lineItems)),
    changed: changedLines(cur.lineItems, prev.lineItems),
    monthly: D(cur.monthlyTotal).eq(D(prev.monthlyTotal)) ? null : { from: prev.monthlyTotal, to: cur.monthlyTotal },
  };
}
