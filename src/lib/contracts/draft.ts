/** แปลง revision ที่บันทึกแล้ว → ค่าในฟอร์ม (ใช้ตั้งต้นการแก้ไขครั้งใหม่จากครั้งล่าสุด) */
import { D } from "@/lib/billing";
import type { RevisionRow } from "./load-detail";
import { computeLine, toDmyBE, type LineDraft, type PhaseDraft } from "./validate";

const s = (v: string | number | null | undefined) => (v == null ? "" : String(v));

/** id บริษัทที่ใช้ร่วมของฉบับนี้ (ตั้งต้นกลุ่มใช้ร่วมในฟอร์มแก้ไข) */
export const sharedWithDraft = (r: RevisionRow): string[] => r.sharedWith.map((x) => x.id);

export function phasesToDraft(r: RevisionRow): PhaseDraft[] {
  // ยอดของแถวใช้ร่วมคำนวณด้วยจำนวนบริษัทในกลุ่มของฉบับเดียวกัน
  const shareN = 1 + sharedWithDraft(r).length;
  return r.phases.map(
    (p): PhaseDraft => ({
      effectiveStart: toDmyBE(p.effectiveStart),
      effectiveEnd: toDmyBE(p.effectiveEnd),
      lines: p.lineItems.map((l): LineDraft => {
        const draft: LineDraft = {
          serviceType: l.serviceType,
          cableType: (l.cableType ?? "") as LineDraft["cableType"],
          origin: l.origin,
          destination: s(l.destination),
          quantity: l.quantity ? D(l.quantity).toString() : "",
          circuitCount: s(l.circuitCount),
          coreNumbers: l.coreNumbers.join(", "),
          distanceKm: l.distanceKm ? D(l.distanceKm).toString() : "",
          rate: l.rate ? D(l.rate).toString() : "",
          monthlyAmount: "",
          shared: l.shareRatio != null,
          shareRatio: l.shareRatio ? D(l.shareRatio).times(100).toDecimalPlaces(4).toString() : "",
          fiberSegmentId: s(l.fiberSegmentId),
          note: s(l.note),
        };
        // ยอดเดิมไม่ตรงสูตร (เช่น ข้อมูลนำเข้าที่มีแต่ยอด) → คงไว้เป็นยอดกำหนดเอง
        const calc = computeLine(draft, shareN);
        if (!calc || !calc.eq(l.monthlyAmount)) draft.monthlyAmount = D(l.monthlyAmount).toFixed(2);
        return draft;
      }),
    }),
  );
}
