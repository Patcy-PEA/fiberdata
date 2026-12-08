/**
 * บันทึกใบเสนอ — เรียกภายใน auditedTransaction (audit log ทุกแถว)
 * ใบเสนอไม่ใช่สัญญา: แก้ทับได้ (ลบระยะ/รายการเดิมทีละแถวให้ audit เห็น แล้วเขียนใหม่) ไม่จอง core/ท่อ/port และไม่สร้างเส้นทาง
 */
import type { TX } from "@/lib/db";
import type { FieldErrors } from "@/lib/contracts/validate";
import type { ParsedQuotation } from "./validate";

const asDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`) : null);

async function partnerErrors(tx: TX, q: ParsedQuotation): Promise<FieldErrors> {
  const errors: FieldErrors = {};
  if (!(await tx.customer.findUnique({ where: { id: q.customerId }, select: { id: true } }))) errors.customerId = "ไม่พบบริษัท";
  const ids = [...new Set(q.phases.flatMap((p) => p.lines.flatMap((l) => l.sharedWith)))];
  const found = new Set((await tx.customer.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((c) => c.id));
  q.phases.forEach((p, pi) =>
    p.lines.forEach((l, li) => {
      if (l.sharedWith.includes(q.customerId)) errors[`phases.${pi}.lines.${li}.sharedWith`] = "บริษัทหลักเป็นบริษัทที่ใช้ร่วมไม่ได้";
      else if (l.sharedWith.some((id) => !found.has(id))) errors[`phases.${pi}.lines.${li}.sharedWith`] = "ไม่พบบริษัทที่ใช้ร่วม";
    }),
  );
  return errors;
}

async function writePhases(tx: TX, quotationId: string, q: ParsedQuotation) {
  for (const p of q.phases) {
    const phase = await tx.quotationPhase.create({
      data: {
        quotationId,
        phaseNo: p.phaseNo,
        effectiveStart: asDate(p.effectiveStart),
        effectiveEnd: asDate(p.effectiveEnd),
        monthlyTotal: p.monthlyTotal,
        sectionNotes: p.sectionNotes,
      },
      select: { id: true },
    });
    // createManyAndReturn (ไม่ใช่ nested create) — audit extension บันทึกได้ทุกแถว
    await tx.quotationLine.createManyAndReturn({
      data: p.lines.map((l) => ({
            phaseId: phase.id,
            lineNo: l.lineNo,
            serviceType: l.serviceType,
            cableType: l.cableType,
            origin: l.origin,
            destination: l.destination,
            quantity: l.quantity,
            quantityUnit: l.quantityUnit,
            circuitCount: l.circuitCount,
            distanceKm: l.distanceKm,
            rate: l.rate,
            monthlyAmount: l.monthlyAmount,
            manualAmount: l.manualAmount,
            sharedWith: l.sharedWith,
            fiberSegmentId: l.fiberSegmentId,
            conduitRouteId: l.conduitRouteId,
            bandwidthRouteId: l.bandwidthRouteId,
            note: l.note,
      })),
    });
  }
}

type Out = { id: string } | { errors: FieldErrors };

const header = (q: ParsedQuotation) => ({
  customerId: q.customerId,
  letterNo: q.letterNo,
  letterDate: asDate(q.letterDate),
  enclosureNo: q.enclosureNo,
  note: q.note,
});

export async function createQuotationTx(tx: TX, q: ParsedQuotation): Promise<Out> {
  const errors = await partnerErrors(tx, q);
  if (Object.keys(errors).length) return { errors };
  const { id } = await tx.quotation.create({ data: header(q), select: { id: true } });
  await writePhases(tx, id, q);
  return { id };
}

export async function updateQuotationTx(tx: TX, id: string, q: ParsedQuotation): Promise<Out> {
  if (!(await tx.quotation.findUnique({ where: { id }, select: { id: true } }))) return { errors: { form: "ไม่พบใบเสนอ" } };
  const errors = await partnerErrors(tx, q);
  if (Object.keys(errors).length) return { errors };
  await tx.quotation.update({ where: { id }, data: header(q) });
  await deletePhasesTx(tx, id);
  await writePhases(tx, id, q);
  return { id };
}

/** ลบระยะ/รายการเป็นแถว ๆ (ไม่พึ่ง cascade ของฐานข้อมูล) เพื่อให้ audit บันทึกค่าเดิมครบ */
async function deletePhasesTx(tx: TX, quotationId: string) {
  await tx.quotationLine.deleteMany({ where: { phase: { quotationId } } });
  await tx.quotationPhase.deleteMany({ where: { quotationId } });
}

export async function deleteQuotationTx(tx: TX, id: string) {
  await deletePhasesTx(tx, id);
  await tx.quotation.delete({ where: { id } });
}
