/**
 * คำนวณฝั่งเส้นทาง Fiber (pure — มี unit test): นับสถานะ core, กรองรายการ, วางแผนระบุเลข core, ปรับจำนวน core, หาเขตจากจังหวัด/อำเภอ
 */
import type { CableType, CoreStatus } from "@/generated/prisma/enums";
import type { RegionRef } from "@/lib/customers/compute";
import { CABLE_NONE } from "./labels";

export type { RegionRef };

export type CoreCounts = {
  total: number;
  inUse: number;
  reserved: number;
  internal: number;
  faulty: number;
  free: number;
  /** core ที่สัญญาขอแล้วแต่ยังไม่ระบุเลข — ห้ามนับรวมกับ "ว่าง" */
  pending: number;
};

/**
 * นับ core ของเส้นทาง: แถวมีเลข = core จริงบนสาย, แถวไม่มีเลข = "รอระบุ"
 * ว่าง = จำนวน core ทั้งเส้น − core ที่มีสถานะอื่น (กันกรณีแถว core ไม่ครบตามจำนวนทั้งเส้น)
 */
export function countCores(totalCores: number, rows: { coreNumber: number | null; status: CoreStatus }[]): CoreCounts {
  const c: CoreCounts = { total: totalCores, inUse: 0, reserved: 0, internal: 0, faulty: 0, free: 0, pending: 0 };
  let numberedPending = 0;
  for (const r of rows) {
    if (r.coreNumber == null) c.pending++;
    else if (r.status === "IN_USE") c.inUse++;
    else if (r.status === "RESERVED") c.reserved++;
    else if (r.status === "PEA_INTERNAL") c.internal++;
    else if (r.status === "FAULTY") c.faulty++;
    else if (r.status === "PENDING") numberedPending++;
  }
  c.pending += numberedPending;
  c.free = Math.max(0, totalCores - c.inUse - c.reserved - c.internal - c.faulty - numberedPending);
  return c;
}

export type SegmentListItem = {
  id: string;
  nodeA: string;
  nodeB: string;
  cableType: CableType | null;
  fiberStandard: string | null;
  /** string ของ Decimal (km) */
  distanceKm: string;
  region: RegionRef | null;
  province: string | null;
  district: string | null;
  cores: CoreCounts;
  /** สัญญา/บริษัทที่ใช้เส้นทางนี้ (ฉบับแก้ไขล่าสุดของแต่ละสัญญา) */
  contractNos: string[];
  companies: string[];
};

export type FiberQuery = { q?: string; region?: string; cable?: string; usage?: string };

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/** กรองรายการเส้นทาง — ค้นจุดต้นทาง/ปลายทาง จังหวัด อำเภอ เลขที่สัญญา ชื่อบริษัท; เขต; ชนิดสาย; การใช้งาน */
export function filterSegments(items: SegmentListItem[], query: FiberQuery): SegmentListItem[] {
  const q = squash(query.q?.trim() ?? "");
  return items.filter((s) => {
    if (q) {
      const hay = [s.nodeA, s.nodeB, s.province ?? "", s.district ?? "", ...s.contractNos, ...s.companies];
      if (!hay.some((h) => squash(h).includes(q))) return false;
    }
    if (query.region && s.region?.code !== query.region) return false;
    if (query.cable && (query.cable === CABLE_NONE ? s.cableType != null : s.cableType !== query.cable)) return false;
    if (query.usage === "PENDING" && s.cores.pending === 0) return false;
    if (query.usage === "IN_USE" && s.cores.inUse === 0) return false;
    if (query.usage === "IDLE" && (s.cores.inUse > 0 || s.cores.pending > 0 || s.cores.reserved > 0 || s.cores.internal > 0)) return false;
    return true;
  });
}

export type FiberTotals = {
  segments: number;
  distanceKm: number;
  cores: CoreCounts;
  /** เขตที่มีเส้นทางมากที่สุด (เสมอกัน → เขตเลขน้อยกว่า; ไม่มีเขต → null) */
  topRegion: { region: RegionRef; count: number } | null;
};

/** ยอดรวมของรายการที่แสดง (ระยะทางปัด 3 ตำแหน่ง — ไม่ใช่ตัวเงิน) */
export function totalsOf(items: SegmentListItem[]): FiberTotals {
  const cores: CoreCounts = { total: 0, inUse: 0, reserved: 0, internal: 0, faulty: 0, free: 0, pending: 0 };
  let km = 0;
  const byRegion = new Map<string, { region: RegionRef; count: number }>();
  for (const s of items) {
    km += Number(s.distanceKm);
    if (s.region) {
      const e = byRegion.get(s.region.code) ?? { region: s.region, count: 0 };
      e.count += 1;
      byRegion.set(s.region.code, e);
    }
    for (const k of Object.keys(cores) as (keyof CoreCounts)[]) cores[k] += s.cores[k];
  }
  const topRegion = [...byRegion.values()].reduce<{ region: RegionRef; count: number } | null>(
    (m, e) => (!m || e.count > m.count || (e.count === m.count && e.region.index < m.region.index) ? e : m),
    null,
  );
  return { segments: items.length, distanceKm: Math.round(km * 1000) / 1000, cores, topRegion };
}

/** "10.347" → "10.347", "10.900" → "10.9" */
export const formatKm = (km: string | number): string => Number(km).toLocaleString("en-US", { maximumFractionDigits: 3 });

// ───────── ระบุเลข core จริงของรายการบริการ (กบข./กดส.) ─────────

export type CoreRow = { id: string; coreNumber: number | null; status: CoreStatus; serviceLineItemId: string | null; reservationId: string | null };

/**
 * core ที่สัญญาผูกได้: ว่าง / "จอง" แบบเดิม (ไม่มีการจองในระบบ) / core ของใบภายนอกที่ กบข. ยืนยันแล้ว (ใช้งาน ไม่มีสัญญา)
 * core ที่รอ กบข. ยืนยันจอง (จอง + มีการจอง) ผูกไม่ได้
 */
export const isClaimableCore = (c: Pick<CoreRow, "status" | "serviceLineItemId" | "reservationId">) =>
  !c.serviceLineItemId && ((c.status === "FREE" && !c.reservationId) || (c.status === "RESERVED" && !c.reservationId) || (c.status === "IN_USE" && !!c.reservationId));

export type AssignPlan = {
  /** core ว่างที่จะเป็น "ใช้งาน" ของรายการนี้ */
  claim: string[];
  /** core เดิมของรายการนี้ที่ไม่ได้เลือกแล้ว → กลับเป็น "ว่าง" */
  release: string[];
  /** แถว "รอระบุ" ที่ระบุเลขครบแล้ว → ลบ */
  removePending: string[];
  /** จำนวนแถว "รอระบุ" ที่ต้องสร้างเพิ่ม (เอาเลขออก) */
  createPending: number;
};

export type Planned<T> = { ok: true; plan: T } | { ok: false; error: string };

/**
 * วางแผนเมื่อฝ่ายเทคนิคระบุเลข core ทั้งชุดของรายการบริการ 1 รายการบนเส้นทางนี้
 * จำนวน core ของรายการ (เลขที่ระบุแล้ว + รอระบุ) คงเดิมเสมอ — จำนวนเปลี่ยนได้จากการแก้ไขสัญญาเท่านั้น
 */
export function planLineCores(rows: CoreRow[], lineItemId: string, numbers: number[], totalCores: number): Planned<AssignPlan> {
  const own = rows.filter((r) => r.serviceLineItemId === lineItemId);
  if (!own.length) return { ok: false, error: "รายการบริการนี้ไม่มี core ในเส้นทางนี้" };
  const wanted = [...new Set(numbers)];
  if (wanted.length !== numbers.length) return { ok: false, error: "เลข core ซ้ำกัน" };
  if (wanted.length > own.length) return { ok: false, error: `รายการนี้ใช้ ${own.length} core — ระบุเลขได้ไม่เกิน ${own.length} เลข` };

  const plan: AssignPlan = { claim: [], release: [], removePending: [], createPending: 0 };
  for (const n of wanted) {
    if (!Number.isInteger(n) || n < 1 || n > totalCores) return { ok: false, error: `เส้นทางนี้มี core 1–${totalCores}` };
    const row = rows.find((r) => r.coreNumber === n);
    if (!row) return { ok: false, error: `ไม่พบ core ${n} ในเส้นทางนี้` };
    if (row.serviceLineItemId === lineItemId) continue;
    // core ของใบที่ยืนยันแล้วผูกได้เหมือน core ว่าง (การจองตามไปเป็น LINKED); รอยืนยันผูกไม่ได้
    if (!isClaimableCore(row)) return { ok: false, error: `core ${n} ไม่ว่าง` };
    plan.claim.push(row.id);
  }
  const keep = new Set(wanted);
  const ownPending: string[] = [];
  for (const r of own) {
    if (r.coreNumber == null) ownPending.push(r.id);
    else if (!keep.has(r.coreNumber)) plan.release.push(r.id);
  }
  const pendingAfter = own.length - wanted.length;
  if (ownPending.length > pendingAfter) plan.removePending = ownPending.slice(0, ownPending.length - pendingAfter);
  else plan.createPending = pendingAfter - ownPending.length;
  return { ok: true, plan };
}

// ───────── ปรับจำนวน core ทั้งเส้น (กบท.) ─────────

export type ResizePlan = { create: number[]; remove: string[] };

/** เพิ่มจำนวน core → สร้าง core ว่างเลขที่ยังไม่มี; ลดจำนวน → ลบได้เฉพาะ core ว่างที่ไม่ผูกสัญญา */
export function planResize(rows: CoreRow[], totalCores: number): Planned<ResizePlan> {
  const blocked = rows.filter((r) => r.coreNumber != null && r.coreNumber > totalCores && (r.status !== "FREE" || r.serviceLineItemId));
  if (blocked.length) {
    const list = blocked.map((r) => r.coreNumber!).sort((a, b) => a - b);
    return { ok: false, error: `ลดเหลือ ${totalCores} core ไม่ได้ — core ${list.join(", ")} ยังไม่ว่าง` };
  }
  const have = new Set(rows.flatMap((r) => (r.coreNumber == null ? [] : [r.coreNumber])));
  const create: number[] = [];
  for (let n = 1; n <= totalCores; n++) if (!have.has(n)) create.push(n);
  return { ok: true, plan: { create, remove: rows.filter((r) => r.coreNumber != null && r.coreNumber > totalCores).map((r) => r.id) } };
}

// ───────── เขตจากจังหวัด/อำเภอ ─────────

export type ProvinceRule = { name: string; defaultRegionId: string; overrides: { district: string; regionId: string }[] };

const normDistrict = (s: string) => s.trim().replace(/^(อำเภอ|อ\.)\s*/, "").replace(/\s+/g, "");

/** เขตของจังหวัด — ถ้าอำเภออยู่คนละเขต (DistrictRegionOverride) ใช้เขตของอำเภอ; ไม่รู้จักจังหวัด → null */
export function resolveRegionId(province: string | null, district: string | null, rules: ProvinceRule[]): string | null {
  if (!province) return null;
  const p = rules.find((x) => x.name === province.trim().replace(/^(จังหวัด|จ\.)\s*/, ""));
  if (!p) return null;
  const d = district ? normDistrict(district) : "";
  return (d && p.overrides.find((o) => normDistrict(o.district) === d)?.regionId) || p.defaultRegionId;
}
