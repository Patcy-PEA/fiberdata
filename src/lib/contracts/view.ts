/** View model ของหน้ารายละเอียดสัญญา — ฟังก์ชันล้วน (ห้าม import ค่าจาก load-detail ที่เป็น server-only) */
import type { ServiceType } from "@/generated/prisma/enums";
import { buildTimeline, D, formatBaht, sum } from "@/lib/billing";
import type { LineItemRow, PhaseRow, RevisionRow } from "./load-detail";
import { SERVICE_ORDER, SERVICE_TYPE_LABEL } from "./labels";

export type VersionState = "EFFECTIVE" | "NOT_STARTED" | "ENDED";
export type EffectiveVersion = { revisionNo: number; state: VersionState; startsOn: string | null } | null;

const byRevDesc = (a: RevisionRow, b: RevisionRow) => b.revisionNo - a.revisionNo;

export function effectiveVersion(revisions: RevisionRow[], today: string): EffectiveVersion {
  if (!revisions.length) return null;
  const highest = [...revisions].sort(byRevDesc)[0];
  let segments;
  try {
    segments = buildTimeline(revisions).segments;
  } catch {
    return { revisionNo: highest.revisionNo, state: "ENDED", startsOn: null };
  }
  const hit = segments.find((s) => s.start <= today && today <= s.end);
  if (hit) return { revisionNo: hit.revisionNo ?? highest.revisionNo, state: "EFFECTIVE", startsOn: null };
  const starts = segments.filter((s) => s.revisionNo === highest.revisionNo).map((s) => s.start).sort();
  if (starts.length && starts[0] > today) return { revisionNo: highest.revisionNo, state: "NOT_STARTED", startsOn: starts[0] };
  return { revisionNo: highest.revisionNo, state: "ENDED", startsOn: null };
}

function defaultPhase(phases: PhaseRow[], today: string): PhaseRow | null {
  if (!phases.length) return null;
  const sorted = [...phases].sort((a, b) => a.phaseNo - b.phaseNo);
  const covering = sorted.find((p) => (!p.effectiveStart || p.effectiveStart <= today) && (!p.effectiveEnd || today <= p.effectiveEnd));
  if (covering) return covering;
  const upcoming = sorted.find((p) => p.effectiveStart && p.effectiveStart > today);
  return upcoming ?? sorted[sorted.length - 1];
}

export function pickView(revisions: RevisionRow[], today: string, q: { rev?: string; phase?: string }) {
  const effective = effectiveVersion(revisions, today);
  const wanted = q.rev != null && q.rev !== "" ? revisions.find((r) => String(r.revisionNo) === q.rev) : undefined;
  const revision = wanted ?? (effective ? (revisions.find((r) => r.revisionNo === effective.revisionNo) ?? null) : null);
  const wantedPhase = q.phase != null && q.phase !== "" ? revision?.phases.find((p) => String(p.phaseNo) === q.phase) : undefined;
  const phase = revision ? (wantedPhase ?? defaultPhase(revision.phases, today)) : null;
  return { revision, phase, isEffective: !!revision && !!effective && revision.revisionNo === effective.revisionNo, effective };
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

export function lineKey(l: LineItemRow): string {
  const norm = (s: string | null) => (s ?? "").trim().toLowerCase();
  return `${l.serviceType}|${norm(l.fiberSegmentId ?? l.origin)}|${norm(l.destination)}`;
}

export function serviceHref(l: LineItemRow, contractId: string): string {
  switch (KIND[l.serviceType]) {
    case "ROUTE":
    case "WAVELENGTH":
      return l.fiberSegmentId ? `/fiber/${l.fiberSegmentId}` : `/fiber?q=${encodeURIComponent(l.origin)}`;
    case "BANDWIDTH":
      return `/bandwidth?contract=${contractId}`;
    case "SITE":
      return `/sites?q=${encodeURIComponent(l.origin)}`;
    case "CONDUIT":
      return `/ducts?contract=${contractId}`;
  }
}

function rateLabelOf(kind: ServiceGroupKind, lines: LineItemRow[]): string | null {
  if (!lines.length || lines.some((l) => l.rate == null)) return null;
  const first = D(lines[0].rate!);
  if (!lines.every((l) => D(l.rate!).eq(first))) return null;
  return `${bahtLabel(first.toString())} บาท/${RATE_UNIT[kind]}/เดือน`;
}

export function groupServices(phase: PhaseRow, previous: PhaseRow | null, contractId: string): { groups: ServiceGroup[]; total: string } {
  const prevKeys = previous ? new Set(previous.lineItems.map(lineKey)) : null;
  const types = [...new Set(phase.lineItems.map((l) => l.serviceType))].sort((a, b) => SERVICE_ORDER[a] - SERVICE_ORDER[b]);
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
      rows: lines.map((line) => ({ line, isNew: prevKeys ? !prevKeys.has(lineKey(line)) : false, href: serviceHref(line, contractId) })),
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

export function changeSummary(cur: PhaseRow, prev: PhaseRow | null) {
  if (!prev) return null;
  const prevKeys = new Set(prev.lineItems.map(lineKey));
  const curKeys = new Set(cur.lineItems.map(lineKey));
  return {
    added: countByType(cur.lineItems.filter((l) => !prevKeys.has(lineKey(l)))),
    removed: countByType(prev.lineItems.filter((l) => !curKeys.has(lineKey(l)))),
    monthly: D(cur.monthlyTotal).eq(D(prev.monthlyTotal)) ? null : { from: prev.monthlyTotal, to: cur.monthlyTotal },
  };
}
