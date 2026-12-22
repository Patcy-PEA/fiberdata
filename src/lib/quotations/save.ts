/**
 * บันทึกใบเสนอ — เรียกภายใน auditedTransaction (audit log ทุกแถว)
 * ใบเสนอไม่ใช่สัญญา: แก้ทับได้ (ลบระยะ/รายการเดิมทีละแถวให้ audit เห็น แล้วเขียนใหม่) ไม่จอง core/ท่อ/port; ต้นทาง/ปลายทางที่ยังไม่มีในทะเบียนสร้างเป็นเส้นทาง/จุดใหม่ให้ (เหมือนตอนบันทึกสัญญา — core ว่างหมด ไม่ถูกจอง)
 */
import type { TX } from "@/lib/db";
import type { FieldErrors } from "@/lib/contracts/validate";
import type { ParsedQuotation } from "./validate";
import type { ParsedRevision } from "@/lib/contracts/validate";
import { resolveSegmentsTx } from "@/lib/contracts/save";
import { bandwidthRouteErrors, resolveBandwidthRoutesTx } from "@/lib/bandwidth/contract";
import { ductRouteErrors, resolveDuctRoutesTx } from "@/lib/ducts/contract";

const asDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`) : null);

async function partnerErrors(tx: TX, q: ParsedQuotation): Promise<FieldErrors> {
  const errors: FieldErrors = {};
  if (!(await tx.customer.findUnique({ where: { id: q.customerId }, select: { id: true } }))) errors.customerId = "ไม่พบบริษัท";
  const ids = [...new Set(q.phases.flatMap((p) => p.lines.flatMap((l) => l.sharedWith)))];
  const found = new Set((await tx.customer.findMany({ where: { id: { in: ids } }, select: { id: true } })).map((c) => c.id));
  if (q.baseContractId) {
    const base = await tx.contract.findUnique({ where: { id: q.baseContractId }, select: { customerId: true, revisions: { orderBy: { revisionNo: "desc" }, take: 1, select: { revisionType: true } } } });
    if (!base) errors.baseContractId = "ไม่พบสัญญาที่จะแก้ไข";
    else if (base.customerId !== q.customerId) errors.baseContractId = "สัญญานี้เป็นของบริษัทอื่น";
    else if (q.revisionType === "AMENDMENT" && base.revisions[0]?.revisionType === "ATTACHMENT_CHANGE")
      errors.revisionType = "ฉบับล่าสุดของสัญญานี้เป็นเอกสารแนบท้าย — ต้องทำเป็นเอกสารแนบท้ายต่อ";
  }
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

/**
 * รายการที่ยังไม่ผูกเส้นทาง → จับคู่ของเดิมหรือสร้างใหม่ในทะเบียน Fiber/Bandwidth/ท่อ (ตัวเดียวกับตอนบันทึกสัญญา)
 * ใบเสนอไม่มีเขตของตัวเอง → เขตว่างไว้ให้ฝ่ายเทคนิคกำหนด; เรียกหลังตรวจผ่านแล้วเท่านั้น
 * ParsedQuotation มีรูปร่างเดียวกับ ParsedRevision ในส่วนที่ resolver ใช้ (phases[].lines) และ spread คืนฟิลด์อื่นครบ
 */
async function resolveRoutesTx(tx: TX, q: ParsedQuotation): Promise<ParsedQuotation> {
  const ctx = { regionId: null, contractNo: q.letterNo ? `ใบเสนอเลขที่ ${q.letterNo}` : "ใบเสนอค่าบริการ", source: "" };
  let rev = q as unknown as ParsedRevision;
  rev = await resolveSegmentsTx(tx, rev, ctx);
  rev = await resolveDuctRoutesTx(tx, rev, ctx);
  rev = await resolveBandwidthRoutesTx(tx, rev, ctx);
  return rev as unknown as ParsedQuotation;
}

const routeErrors = async (tx: TX, q: ParsedQuotation): Promise<FieldErrors> => ({
  ...(await ductRouteErrors(tx, q as unknown as ParsedRevision)),
  ...(await bandwidthRouteErrors(tx, q as unknown as ParsedRevision)),
});

type Out = { id: string } | { errors: FieldErrors };

const header = (q: ParsedQuotation) => ({
  customerId: q.customerId,
  letterNo: q.letterNo,
  letterDate: asDate(q.letterDate),
  enclosureNo: q.enclosureNo,
  note: q.note,
  revisionType: q.revisionType,
  baseContractId: q.baseContractId,
  contractEnd: asDate(q.contractEnd),
});

export async function createQuotationTx(tx: TX, q: ParsedQuotation): Promise<Out> {
  const errors = { ...(await partnerErrors(tx, q)), ...(await routeErrors(tx, q)) };
  if (Object.keys(errors).length) return { errors };
  q = await resolveRoutesTx(tx, q);
  const { id } = await tx.quotation.create({ data: header(q), select: { id: true } });
  await writePhases(tx, id, q);
  return { id };
}

export async function updateQuotationTx(tx: TX, id: string, q: ParsedQuotation): Promise<Out> {
  if (!(await tx.quotation.findUnique({ where: { id }, select: { id: true } }))) return { errors: { form: "ไม่พบใบเสนอ" } };
  const errors = { ...(await partnerErrors(tx, q)), ...(await routeErrors(tx, q)) };
  if (Object.keys(errors).length) return { errors };
  q = await resolveRoutesTx(tx, q);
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

const YM_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDate = (iso: string) => ISO_RE.test(iso) && new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) === iso;

/** ตารางคำนวณค่าบริการ: เดือนเริ่มเรียกเก็บ (YYYY-MM) + ช่วงวันที่ค่าบริการเดิมที่ชำระไว้ (YYYY-MM-DD) — null = ล้างค่า */
export async function setBillingMonthsTx(
  tx: TX,
  id: string,
  v: { billingStart: string | null; paidFrom: string | null; paidTo: string | null; paidMonthly?: string | null },
): Promise<{ ok: true } | { message: string }> {
  if (v.billingStart !== null && !YM_RE.test(v.billingStart)) return { message: "รูปแบบเดือนไม่ถูกต้อง (ต้องเป็นปี-เดือน เช่น 2027-01)" };
  for (const d of [v.paidFrom, v.paidTo]) if (d !== null && !validDate(d)) return { message: "รูปแบบวันที่ไม่ถูกต้อง (ต้องเป็นปี-เดือน-วัน เช่น 2026-12-31)" };
  if (v.paidMonthly != null && !(/^\d{1,12}(\.\d{1,2})?$/.test(v.paidMonthly) && Number(v.paidMonthly) > 0)) return { message: "ค่าบริการเดิมต้องเป็นตัวเลขมากกว่า 0 (ทศนิยมไม่เกิน 2 ตำแหน่ง)" };
  if (v.paidFrom && v.paidTo && v.paidTo < v.paidFrom) return { message: "วันสิ้นสุดของค่าบริการเดิมต้องไม่ก่อนวันเริ่มนับ" };
  if (!(await tx.quotation.findUnique({ where: { id }, select: { id: true } }))) return { message: "ไม่พบใบเสนอนี้" };
  await tx.quotation.update({
    where: { id },
    data: { billingStartMonth: asDate(v.billingStart && v.billingStart + "-01"), paidFromDate: asDate(v.paidFrom), paidToDate: asDate(v.paidTo), paidMonthlyFee: v.paidMonthly ?? null },
  });
  return { ok: true };
}
