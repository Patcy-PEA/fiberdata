/**
 * ใบเสนอ → ค่าตั้งต้นของฟอร์มสัญญา (/contracts/new?quotation=<id>)
 * ใบเสนอเก็บระยะ/รายการรูปเดียวกับสัญญา จึงแปลงตรง ๆ — ผู้ใช้กรอกเพิ่มแค่เลขที่สัญญา วันที่ลงนาม
 * วันที่ที่ใบเสนอเว้นไว้ (ระยะเดียว / "เป็นต้นไป") และหลักประกัน
 */
import type { CableType, ServiceType } from "@/generated/prisma/enums";
import { D, type MoneyInput } from "@/lib/billing";
import { toDmyBE, type LineDraft, type PhaseDraft } from "@/lib/contracts/validate";

export type QuotationPhaseLike = {
  effectiveStart: string | null;
  effectiveEnd: string | null;
  /** หมายเหตุใต้ตาราง (เฉพาะใบเสนอ — ไม่ส่งต่อไปสัญญา) */
  sectionNotes?: Record<string, string>;
  lines: {
    serviceType: ServiceType;
    cableType: CableType | null;
    origin: string;
    destination: string | null;
    quantity: MoneyInput;
    circuitCount: number | null;
    distanceKm: MoneyInput | null;
    rate: MoneyInput | null;
    manualAmount: MoneyInput | null;
    sharedWith: string[];
    fiberSegmentId: string | null;
    conduitRouteId: string | null;
    bandwidthRouteId: string | null;
    note: string | null;
  }[];
};

const s = (v: MoneyInput | null | undefined) => (v == null ? "" : D(v).toString());

export function draftToContractPhases(phases: QuotationPhaseLike[]): PhaseDraft[] {
  return phases.map((p) => ({
    effectiveStart: toDmyBE(p.effectiveStart),
    effectiveEnd: toDmyBE(p.effectiveEnd),
    lines: p.lines.map(
      (l): LineDraft => ({
        serviceType: l.serviceType,
        cableType: l.cableType ?? "",
        origin: l.origin,
        destination: l.destination ?? "",
        quantity: s(l.quantity),
        circuitCount: l.circuitCount == null ? "" : String(l.circuitCount),
        coreNumbers: "",
        distanceKm: s(l.distanceKm),
        rate: s(l.rate),
        monthlyAmount: l.manualAmount == null ? "" : D(l.manualAmount).toFixed(2),
        sharedWith: l.sharedWith,
        shareRatio: "",
        fiberSegmentId: l.fiberSegmentId ?? "",
        conduitRouteId: l.conduitRouteId ?? "",
        bandwidthRouteId: l.bandwidthRouteId ?? "",
        note: l.note ?? "",
      }),
    ),
  }));
}
