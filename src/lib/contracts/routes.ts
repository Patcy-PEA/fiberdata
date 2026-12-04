/**
 * จับคู่ "ต้นทาง → ปลายทาง" ที่พิมพ์ในฟอร์มกับเส้นทาง (FiberSegment) ที่มีในระบบ — pure ใช้ได้ทั้ง client และ server
 */
import type { CableType, ServiceType } from "@/generated/prisma/enums";
import { FIBER_TYPES, ROUTE_TYPES } from "./validate";

export type SegmentLite = { id: string; nodeA: string; nodeB: string; cableType: CableType | null; distanceKm: string };

/** ตัดช่องว่างหัวท้าย ยุบช่องว่างซ้อนเป็นช่องเดียว และแปลงเป็นตัวพิมพ์เล็ก (ภาษาไทยไม่กระทบ) */
export const normNode = (s: string): string => s.trim().replace(/\s+/g, " ").toLowerCase();

/** คีย์เส้นทางไม่สนทิศทาง: A→B เท่ากับ B→A */
export const routeKey = (a: string, b: string): string => [normNode(a), normNode(b)].sort().join(" ⇄ ");

/** ชนิดสายของเส้นทางที่รองรับบริการนี้ได้หรือไม่ (เส้นทางที่ไม่ระบุชนิดสาย = รับได้) */
export function cableAccepts(serviceType: ServiceType, lineCable: CableType | null, segCable: CableType | null): boolean {
  switch (serviceType) {
    case "DARK_FIBER":
      return segCable == null || segCable === (lineCable ?? "ADSS");
    case "OPGW":
      return segCable == null || segCable === "OPGW";
    case "SUBMARINE":
      return segCable == null || segCable === "SUBMARINE";
    case "WAVELENGTH":
      return true;
    default:
      return false;
  }
}

export function findSegment(
  segments: SegmentLite[],
  serviceType: ServiceType,
  lineCable: CableType | null,
  origin: string,
  destination: string,
): SegmentLite | null {
  const key = routeKey(origin, destination);
  return segments.find((s) => routeKey(s.nodeA, s.nodeB) === key && cableAccepts(serviceType, lineCable, s.cableType)) ?? null;
}

/**
 * ปลายทางที่เชื่อมกับต้นทางนี้อยู่แล้วในระบบ (ไม่สนทิศทาง/ช่องว่าง/ตัวพิมพ์) เฉพาะเส้นทางที่ชนิดสายรองรับบริการนี้
 * ใช้แนะนำ "คู่เส้นทาง" ตอนกรอก — ไม่ซ้ำชื่อ เรียงตามชื่อ
 */
export function pairedEnds(segments: SegmentLite[], serviceType: ServiceType, lineCable: CableType | null, origin: string): { name: string; distanceKm: string }[] {
  const o = normNode(origin);
  if (!o) return [];
  const out = new Map<string, { name: string; distanceKm: string }>();
  for (const s of segments) {
    if (!cableAccepts(serviceType, lineCable, s.cableType)) continue;
    const other = normNode(s.nodeA) === o ? s.nodeB : normNode(s.nodeB) === o ? s.nodeA : null;
    if (other == null || normNode(other) === o) continue;
    if (!out.has(normNode(other))) out.set(normNode(other), { name: other.trim(), distanceKm: s.distanceKm });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, "th"));
}

/**
 * ปลายทางที่เชื่อมกับต้นทางนี้อยู่แล้วในทะเบียน Bandwidth / ท่อร้อยสาย (ไม่สนทิศทาง/ช่องว่าง/ตัวพิมพ์) — เส้นทางจุดเดียว (ไม่มีปลายทาง) ไม่นับ
 * distanceKm มีเฉพาะทะเบียนที่เก็บระยะ (ท่อร้อยสาย)
 */
export function pairedRoutes(routes: { origin: string; destination: string | null; distanceKm?: string }[], origin: string): { name: string; distanceKm?: string }[] {
  const o = normNode(origin);
  if (!o) return [];
  const out = new Map<string, { name: string; distanceKm?: string }>();
  for (const r of routes) {
    if (!r.destination?.trim()) continue;
    const other = normNode(r.origin) === o ? r.destination : normNode(r.destination) === o ? r.origin : null;
    if (other == null || normNode(other) === o || out.has(normNode(other))) continue;
    out.set(normNode(other), { name: other.trim(), distanceKm: r.distanceKm });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, "th"));
}

/** ชนิดสายของเส้นทางใหม่ที่ระบบสร้างให้ */
export function newSegmentCable(serviceType: ServiceType, lineCable: CableType | null): CableType | null {
  switch (serviceType) {
    case "DARK_FIBER":
      return lineCable ?? "ADSS";
    case "OPGW":
      return "OPGW";
    case "SUBMARINE":
      return "SUBMARINE";
    default:
      return null;
  }
}

const stripCompany = (s: string) =>
  s
    .replace(/บริษัท|จำกัด|\(มหาชน\)|มหาชน/g, "")
    .replace(/\s+/g, "")
    .toLowerCase();

/** ชื่อบริษัทคล้ายกัน (ตัดคำนำหน้า/ท้ายชื่อ และช่องว่างแล้วเท่ากัน) — ใช้เตือนชื่อซ้ำ */
export const similarCompanyName = (a: string, b: string): boolean => {
  const x = stripCompany(a);
  return x !== "" && x === stripCompany(b);
};

/** จำนวน core ของเส้นทางใหม่ที่ระบบสร้างให้ */
export const NEW_SEGMENT_CORES = 24;

/** registry = ฐานข้อมูลที่จะสร้างเส้นทางใหม่ (ไม่ระบุ = Fiber optic); destination ว่าง = จุดเดียว (Bandwidth/ท่อ) */
export type NewRoute = { origin: string; destination: string; cableType: CableType | null; registry?: "FIBER" | "BANDWIDTH" | "CONDUIT"; distanceKm?: string | null };

/**
 * เส้นทางใหม่ที่จะถูกสร้างใน Fiber optic เมื่อบันทึกสัญญา (แถวช่วงสายที่ไม่มีในระบบ) — ต้น→ปลาย กับ ปลาย→ต้น ชนิดสายเดียวกันนับเป็นเส้นเดียว
 * ใช้กฎเดียวกับที่ server สร้างจริง (findSegment + newSegmentCable)
 */
export function newRoutesOf(
  lines: { serviceType: ServiceType; cableType: CableType | null; origin: string; destination: string; fiberSegmentId?: string | null; distanceKm?: string }[],
  segments: SegmentLite[],
): NewRoute[] {
  const out = new Map<string, NewRoute>();
  for (const l of lines) {
    if (!FIBER_TYPES.includes(l.serviceType) || l.fiberSegmentId || !l.origin.trim() || !l.destination.trim()) continue;
    if (findSegment(segments, l.serviceType, l.cableType, l.origin, l.destination)) continue;
    const cableType = newSegmentCable(l.serviceType, l.cableType);
    const key = `${routeKey(l.origin, l.destination)}|${cableType ?? ""}`;
    if (!out.has(key)) out.set(key, { origin: l.origin.trim(), destination: l.destination.trim(), cableType, ...(l.distanceKm?.trim() ? { distanceKm: l.distanceKm.trim() } : {}) });
  }
  return [...out.values()];
}

export type CoreOverflowLine = {
  serviceType: ServiceType;
  cableType: CableType | null;
  origin: string;
  destination: string | null;
  quantity: string;
  fiberSegmentId: string | null;
  /** ถ้าระบุและไม่ใช่ CORE แถวนี้ไม่นับ core (เช่น ท่อร้อยสายนับเป็นช่อง) */
  quantityUnit?: string;
};

/**
 * แถวของสัญญาเดียว (ระยะเดียวกัน) ที่ใช้เส้นทางเดียวกัน รวม core ต้องไม่เกินจำนวน core ของเส้นทาง
 * คืน index ของแถว → ข้อความเตือน (ทุกแถวในกลุ่มที่เกิน) — pure ใช้ได้ทั้ง client และ server
 * core ของแถว = Math.round(Number(quantity)) เหมือนที่ writeRevision ผูกจริง
 */
export function routeCoreOverflow(lines: CoreOverflowLine[], segments: (SegmentLite & { totalCores: number })[]): Map<number, string> {
  const groups = new Map<string, { total: number; sum: number; idx: number[]; origin: string; destination: string }>();
  lines.forEach((l, i) => {
    if (!ROUTE_TYPES.includes(l.serviceType)) return;
    if (l.quantityUnit && l.quantityUnit !== "CORE") return;
    const dest = (l.destination ?? "").trim();
    let key: string;
    let total: number;
    if (l.fiberSegmentId) {
      const s = segments.find((x) => x.id === l.fiberSegmentId);
      if (!s) return;
      key = `id:${s.id}`;
      total = s.totalCores;
    } else {
      if (!l.origin.trim() || !dest) return;
      const hit = findSegment(segments, l.serviceType, l.cableType, l.origin, dest);
      const s = hit && segments.find((x) => x.id === hit.id);
      if (s) {
        key = `id:${s.id}`;
        total = s.totalCores;
      } else {
        key = `new:${routeKey(l.origin, dest)}|${newSegmentCable(l.serviceType, l.cableType) ?? ""}`;
        total = NEW_SEGMENT_CORES;
      }
    }
    const cores = Math.round(Number(l.quantity));
    const g = groups.get(key) ?? { total, sum: 0, idx: [], origin: l.origin.trim(), destination: dest };
    g.sum += Number.isFinite(cores) ? cores : 0;
    g.idx.push(i);
    groups.set(key, g);
  });
  const out = new Map<number, string>();
  for (const g of groups.values()) {
    if (g.sum <= g.total) continue;
    const msg = `เส้นทาง ${g.origin} – ${g.destination} ใช้รวม ${g.sum} core เกินจำนวน core ของเส้นทาง (${g.total} core) อยู่ ${g.sum - g.total} core`;
    for (const i of g.idx) out.set(i, msg);
  }
  return out;
}
