/** แปลงใบยืนยันเป็นต้นร่างฟอร์มใบเสนอ — บริษัท + 1 ระยะ + รายการ (อัตราใช้ค่าตั้งต้นของบริการ; หมายเลข core/port ไปอยู่ในหมายเหตุแถว) */
import { emptyLine } from "@/lib/contracts/validate";
import { emptyQuotation, type QuotationDraft } from "@/lib/quotations/validate";
import type { ParsedConnectionLine } from "./validate";

export type ConnectionForQuote = { customerId: string | null; lines: ParsedConnectionLine[] };

export function toQuotationDraft(c: ConnectionForQuote): QuotationDraft {
  const q = emptyQuotation(c.customerId ?? "");
  q.phases = [
    {
      effectiveStart: "",
      effectiveEnd: "",
      sectionNotes: {},
      lines: c.lines.map((l) => ({
        ...emptyLine(l.serviceType),
        cableType: l.cableType ?? "",
        origin: l.origin,
        destination: l.destination ?? "",
        quantity: l.quantity,
        circuitCount: l.circuitCount === null ? "" : String(l.circuitCount),
        distanceKm: l.distanceKm ?? "",
        note: [l.identifiers && `หมายเลข: ${l.identifiers}`, l.note].filter(Boolean).join(" · "),
      })),
    },
  ];
  return q;
}
