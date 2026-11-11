import { fromDbDate, guaranteeAmount, type RevisionInput } from "@/lib/billing";
import { currentAudit } from "@/lib/audit/context";
import type { TX } from "@/lib/db";
import { createDocumentTx, type DocumentInputBase } from "@/lib/documents/save";
import { assertSafeKey, getStorage } from "@/lib/files/storage";
import { effectivePhaseIndex, planCores, type CoreNeed } from "./cores";
import { contractValueWith, type FieldErrors, type ParsedHeader, type ParsedRevision } from "./validate";

/**
 * เขียนสัญญา/การแก้ไขสัญญาใน transaction เดียว (เรียกภายใน auditedTransaction)
 * ทุกแถวสร้างด้วย create แยกทีละแถว (ไม่ใช้ nested create) เพื่อให้ audit log บันทึกครบทุกแถว
 */

type Out = { id: string; revisionNo?: number } | { errors: FieldErrors } | { message: string };

export const ATTACHMENT_MISSING = "ไม่พบไฟล์ที่อัปโหลด กรุณาอัปโหลดใหม่";

/**
 * ไฟล์ที่อัปโหลดไว้ระหว่างกรอกฟอร์มต้องมีอยู่จริงใน storage (ตรวจก่อนเขียนแถวใด ๆ)
 * คืนข้อมูลไฟล์โดยใช้ชนิด/ขนาดตามที่เก็บจริง (ไม่เชื่อค่าจาก client) — ไม่พบ/key ไม่ปลอดภัย → null
 */
async function storedAttachment(a: DocumentInputBase): Promise<DocumentInputBase | null> {
  try {
    assertSafeKey(a.key);
  } catch {
    return null;
  }
  const f = await getStorage().stat(a.key);
  return f ? { ...a, mimeType: f.mimeType, sizeBytes: f.size } : null;
}

export const ATTACHMENT_DUPLICATE = "ไฟล์นี้แนบซ้ำแล้ว";

/** ตรวจไฟล์แนบทุกไฟล์ — error ราย path "attachments.i" (ฟอร์มแสดงที่ไฟล์นั้น) */
async function storedAttachments(list: DocumentInputBase[]): Promise<{ files: DocumentInputBase[]; errors: FieldErrors }> {
  const files: DocumentInputBase[] = [];
  const errors: FieldErrors = {};
  const seen = new Set<string>();
  for (const [i, a] of list.entries()) {
    if (seen.has(a.key)) {
      errors[`attachments.${i}`] = ATTACHMENT_DUPLICATE;
      continue;
    }
    seen.add(a.key);
    const f = await storedAttachment(a);
    if (f) files.push(f);
    else errors[`attachments.${i}`] = ATTACHMENT_MISSING;
  }
  return { files, errors };
}

/** สร้างแถว Document ของไฟล์แนบ ผูกกับฉบับที่เพิ่งบันทึก — ผู้อัปโหลด = ผู้ทำรายการของ auditedTransaction */
async function attachToRevision(tx: TX, a: DocumentInputBase, contractId: string, revisionId: string) {
  const uploadedBy = currentAudit()?.actor;
  if (!uploadedBy) throw new Error("ต้องบันทึกไฟล์แนบภายใน auditedTransaction");
  await createDocumentTx(tx, { ...a, contractId, revisionId, uploadedBy });
}

const iso = (d: Date | null) => (d ? fromDbDate(d) : null);
const asDate = (s: string) => new Date(`${s}T00:00:00Z`);

/** ช่วงสายที่เลือกต้องมีจริง และเลข core ไม่เกินจำนวน core ของช่วงสาย */
async function segmentErrors(tx: TX, rev: ParsedRevision): Promise<FieldErrors> {
  const ids = [...new Set(rev.phases.flatMap((p) => p.lines.map((l) => l.fiberSegmentId).filter((x): x is string => !!x)))];
  if (!ids.length) return {};
  const segs = new Map((await tx.fiberSegment.findMany({ where: { id: { in: ids } }, select: { id: true, totalCores: true } })).map((s) => [s.id, s.totalCores]));
  const errors: FieldErrors = {};
  rev.phases.forEach((p, pi) =>
    p.lines.forEach((l, li) => {
      if (!l.fiberSegmentId) return;
      const path = `phases.${pi}.lines.${li}`;
      const total = segs.get(l.fiberSegmentId);
      if (total === undefined) errors[`${path}.fiberSegmentId`] = "ไม่พบช่วงสายนี้";
      else if (l.coreNumbers.some((n) => n > total)) errors[`${path}.coreNumbers`] = `ช่วงสายนี้มี ${total} core`;
      else if (l.quantityUnit === "CORE" && Number(l.quantity) > total) errors[`${path}.quantity`] = `ช่วงสายนี้มี ${total} core`;
    }),
  );
  return errors;
}

/** สร้าง revision + ระยะ + รายการ คืน id ของรายการในระยะที่มีผล (สำหรับผูก core) */
async function writeRevision(tx: TX, contractId: string, revisionNo: number, rev: ParsedRevision, totalValue: string | null, guarantee: string | null, today: string) {
  const r = await tx.contractRevision.create({
    data: {
      contractId,
      revisionNo,
      revisionType: rev.revisionType,
      signedDate: rev.signedDate ? asDate(rev.signedDate) : null,
      documentRefs: rev.documentRefs,
      totalContractValue: totalValue,
      guaranteeAmount: guarantee,
      note: rev.note,
    },
    select: { id: true },
  });
  const eff = effectivePhaseIndex(rev.phases, today);
  const needs: CoreNeed[] = [];
  for (const [pi, p] of rev.phases.entries()) {
    const phase = await tx.revisionPhase.create({
      data: { revisionId: r.id, phaseNo: p.phaseNo, effectiveStart: asDate(p.effectiveStart), effectiveEnd: asDate(p.effectiveEnd), monthlyTotal: p.monthlyTotal },
      select: { id: true },
    });
    for (const l of p.lines) {
      const li = await tx.serviceLineItem.create({ data: { ...l, phaseId: phase.id }, select: { id: true } });
      if (pi === eff && l.fiberSegmentId && l.quantityUnit === "CORE") {
        needs.push({ key: li.id, segmentId: l.fiberSegmentId, cores: Math.round(Number(l.quantity)), coreNumbers: l.coreNumbers });
      }
    }
  }
  return { revisionId: r.id, needs };
}

/** ผูก core ตามแผน — core เดิมของสัญญา = core ที่ผูกกับรายการของ revision ก่อนหน้า */
async function applyCores(tx: TX, contractId: string, needs: CoreNeed[]) {
  const existing = await tx.coreAssignment.findMany({
    where: { serviceLineItem: { phase: { revision: { contractId } } }, NOT: { serviceLineItemId: { in: needs.map((n) => n.key) } } },
    select: { id: true, segmentId: true, coreNumber: true, status: true },
  });
  const plan = planCores(existing, needs);
  for (const x of plan.relink) await tx.coreAssignment.update({ where: { id: x.id }, data: { serviceLineItemId: x.key } });
  for (const x of plan.claim) {
    const hit = await tx.coreAssignment.findFirst({ where: { segmentId: x.segmentId, coreNumber: x.coreNumber, status: "FREE" }, select: { id: true } });
    if (hit) await tx.coreAssignment.update({ where: { id: hit.id }, data: { status: "IN_USE", serviceLineItemId: x.key } });
    // core เลขนั้นไม่ว่าง → ให้เป็นรอระบุ ฝ่ายเทคนิคตรวจสอบภายหลัง
    else await tx.coreAssignment.create({ data: { segmentId: x.segmentId, serviceLineItemId: x.key, status: "PENDING", coreNumber: null } });
  }
  for (const x of plan.createPending)
    for (let i = 0; i < x.count; i++) await tx.coreAssignment.create({ data: { segmentId: x.segmentId, serviceLineItemId: x.key, status: "PENDING", coreNumber: null } });
  for (const id of plan.release) await tx.coreAssignment.update({ where: { id }, data: { status: "FREE", serviceLineItemId: null } });
  for (const id of plan.remove) await tx.coreAssignment.delete({ where: { id } });
}

const asInput = (no: number, rev: ParsedRevision) => ({
  revisionNo: no,
  phases: rev.phases.map((p) => ({ phaseNo: p.phaseNo, effectiveStart: p.effectiveStart, effectiveEnd: p.effectiveEnd, monthlyTotal: p.monthlyTotal })),
});

export async function createContractTx(tx: TX, h: ParsedHeader, rev: ParsedRevision, today: string, attachments: DocumentInputBase[] = []): Promise<Out> {
  const { files, errors } = await storedAttachments(attachments);
  if (await tx.contract.findUnique({ where: { contractNo: h.contractNo }, select: { id: true } })) errors.contractNo = "เลขที่สัญญานี้มีในระบบแล้ว";
  if (!(await tx.customer.findUnique({ where: { id: h.customerId }, select: { id: true } }))) errors.customerId = "ไม่พบคู่สัญญา";
  if (h.regionId && !(await tx.region.findUnique({ where: { id: h.regionId }, select: { id: true } }))) errors.regionId = "เขตไม่ถูกต้อง";
  Object.assign(errors, await segmentErrors(tx, rev));
  if (Object.keys(errors).length) return { errors };

  const total = contractValueWith([], asInput(0, rev));
  const guarantee = rev.guaranteeAmount ?? (total ? guaranteeAmount(total).toFixed(2) : null);
  const c = await tx.contract.create({
    data: {
      ...h,
      signedDate: rev.signedDate ? asDate(rev.signedDate) : null,
      startDate: asDate(rev.phases[0].effectiveStart),
      endDate: asDate(rev.phases.at(-1)!.effectiveEnd),
      guaranteeAmount: guarantee,
    },
    select: { id: true },
  });
  const { revisionId, needs } = await writeRevision(tx, c.id, 0, { ...rev, revisionType: "ORIGINAL" }, total?.toFixed(2) ?? null, guarantee, today);
  await applyCores(tx, c.id, needs);
  for (const f of files) await attachToRevision(tx, f, c.id, revisionId);
  return { id: c.id };
}

/** การแก้ไขสัญญา = revision ใหม่เสมอ (ไม่แก้ revision เดิม); หัวสัญญาอัปเดตเฉพาะค่าที่สะท้อน revision ล่าสุด */
export async function reviseContractTx(tx: TX, contractId: string, rev: ParsedRevision, today: string, attachments: DocumentInputBase[] = []): Promise<Out> {
  const k = await tx.contract.findUnique({
    where: { id: contractId },
    select: {
      status: true,
      startDate: true,
      revisions: { select: { revisionNo: true, phases: { select: { phaseNo: true, effectiveStart: true, effectiveEnd: true, monthlyTotal: true } } } },
    },
  });
  if (!k) return { message: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" };
  if (k.status === "CANCELLED") return { message: "สัญญานี้ถูกยกเลิกแล้ว แก้ไขไม่ได้" };
  const stored = await storedAttachments(attachments);
  const errors = { ...(await segmentErrors(tx, rev)), ...stored.errors };
  if (Object.keys(errors).length) return { errors };

  const revisionNo = Math.max(-1, ...k.revisions.map((r) => r.revisionNo)) + 1;
  const previous: RevisionInput[] = k.revisions.map((r) => ({
    revisionNo: r.revisionNo,
    phases: r.phases.map((p) => ({ phaseNo: p.phaseNo, effectiveStart: iso(p.effectiveStart), effectiveEnd: iso(p.effectiveEnd), monthlyTotal: p.monthlyTotal.toString() })),
  }));
  const total = contractValueWith(previous, asInput(revisionNo, rev));
  const guarantee = rev.guaranteeAmount ?? (total ? guaranteeAmount(total).toFixed(2) : null);

  const { revisionId, needs } = await writeRevision(tx, contractId, revisionNo, rev, total?.toFixed(2) ?? null, guarantee, today);
  const first = rev.phases[0].effectiveStart;
  const start = iso(k.startDate);
  await tx.contract.update({
    where: { id: contractId },
    data: {
      endDate: asDate(rev.phases.at(-1)!.effectiveEnd),
      ...(!start || first < start ? { startDate: asDate(first) } : {}),
      ...(guarantee ? { guaranteeAmount: guarantee } : {}),
      // สัญญาที่หมดอายุแล้วต่อด้วยการแก้ไข → กลับมาใช้งาน
      ...(k.status === "EXPIRED" && rev.phases.at(-1)!.effectiveEnd >= today ? { status: "ACTIVE" as const } : {}),
    },
  });
  await applyCores(tx, contractId, needs);
  for (const f of stored.files) await attachToRevision(tx, f, contractId, revisionId);
  return { id: contractId, revisionNo };
}
