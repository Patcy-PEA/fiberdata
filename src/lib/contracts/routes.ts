/**
 * จับคู่ "ต้นทาง → ปลายทาง" ที่พิมพ์ในฟอร์มกับเส้นทาง (FiberSegment) ที่มีในระบบ — pure ใช้ได้ทั้ง client และ server
 */
import type { CableType, ServiceType } from "@/generated/prisma/enums";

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
