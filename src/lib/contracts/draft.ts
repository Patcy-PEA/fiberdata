/** แปลง revision ที่บันทึกแล้ว → ค่าในฟอร์ม (ใช้ตั้งต้นการแก้ไขครั้งใหม่จากครั้งล่าสุด) */
import { D } from "@/lib/billing";
import type { RevisionRow } from "./load-detail";
import { computeLine, toDmyBE, type LineDraft, type PhaseDraft } from "./validate";

const s = (v: string | number | null | undefined) => (v == null ? "" : String(v));

export function phasesToDraft(r: RevisionRow): PhaseDraft[] {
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
          // ข้อมูลเก่าที่มี shareRatio แต่ไม่มีบริษัทของแถว → ไม่ใช้ร่วม และยอดถูกตรึงเป็นยอดกำหนดเอง
          sharedWith: l.sharedWith.map((x) => x.id),
          shareRatio: l.shareRatio ? D(l.shareRatio).times(100).toDecimalPlaces(4).toString() : "",
          fiberSegmentId: s(l.fiberSegmentId),
          conduitRouteId: s(l.conduitRouteId),
          bandwidthRouteId: s(l.bandwidthRouteId),
          note: s(l.note),
        };
        // ยอดเดิมไม่ตรงสูตร (เช่น ข้อมูลนำเข้าที่มีแต่ยอด) → คงไว้เป็นยอดกำหนดเอง
        const calc = computeLine(draft);
        if (!calc || !calc.eq(l.monthlyAmount)) draft.monthlyAmount = D(l.monthlyAmount).toFixed(2);
        return draft;
      }),
    }),
  );
}
