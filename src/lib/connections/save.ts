/**
 * บันทึกใบยืนยันการเชื่อมต่อ — เรียกภายใน auditedTransaction (audit log ทุกแถว)
 * ใบที่ส่งแล้ว (SENT/QUOTED) แก้ผ่านที่นี่ไม่ได้ — ต้องถอนกลับเป็นร่างก่อน (reopenConnectionTx)
 * ลายเซ็น: sig.* = undefined คงเดิม · null ลบ · string = key ไฟล์ใหม่ (ไฟล์เก่าที่ถูกแทน/ลบ คืนใน replaced ให้ผู้เรียกลบหลัง commit)
 */
import type { Prisma } from "@/generated/prisma/client";
import type { TX } from "@/lib/db";
import { loadMuted } from "@/lib/notifications/load-muted";
import { dropMuted } from "@/lib/notifications/mute";
import type { NotificationDraft } from "@/lib/notifications/rules";
import type { ParsedConnection } from "./validate";

const asDate = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`) : null);
export type SigKeys = { pea: string | null | undefined; company: string | null | undefined };
type Out = { id: string; replaced: string[] } | { message: string };

const LOCKED = "ใบนี้ส่งให้ กบท. แล้ว แก้ไขไม่ได้ — ถอนกลับเป็นร่างก่อน";

export async function saveConnectionTx(tx: TX, id: string | null, p: ParsedConnection, sig: SigKeys, createdBy: string): Promise<Out> {
  if (!(await tx.region.findUnique({ where: { id: p.regionId }, select: { id: true } }))) return { message: "ไม่พบเขต กฟภ. ที่เลือก" };
  if (p.customerId && !(await tx.customer.findUnique({ where: { id: p.customerId }, select: { id: true } }))) return { message: "ไม่พบบริษัทที่เลือก" };
  const old = id ? await tx.connectionConfirmation.findUnique({ where: { id }, select: { id: true, status: true, peaSignatureKey: true, companySignatureKey: true } }) : null;
  if (id && !old) return { message: "ไม่พบใบยืนยันนี้" };
  if (old && old.status !== "DRAFT") return { message: LOCKED };

  const data = {
    regionId: p.regionId,
    provinceName: p.provinceName,
    siteName: p.siteName,
    customerId: p.customerId,
    companyName: p.companyName,
    repName: p.repName,
    repPhone: p.repPhone,
    visitDate: asDate(p.visitDate),
    preparedDate: asDate(p.preparedDate)!,
    certified: p.certified,
    peaSignerName: p.peaSignerName,
    peaSignerPosition: p.peaSignerPosition,
    peaSignerDivision: p.peaSignerDivision,
    peaSignDate: asDate(p.peaSignDate),
    companySignerName: p.companySignerName,
    companySignerPosition: p.companySignerPosition,
    companySignerDivision: p.companySignerDivision,
    companySignDate: asDate(p.companySignDate),
    ...(sig.pea !== undefined && { peaSignatureKey: sig.pea }),
    ...(sig.company !== undefined && { companySignatureKey: sig.company }),
  };
  const saved = id ? await tx.connectionConfirmation.update({ where: { id }, data, select: { id: true } }) : await tx.connectionConfirmation.create({ data: { ...data, createdBy }, select: { id: true } });
  // ลบ/เขียนรายการเป็นแถว ๆ (ไม่พึ่ง cascade) ให้ audit เห็นค่าเดิม
  await tx.connectionLine.deleteMany({ where: { confirmationId: saved.id } });
  if (p.lines.length) await tx.connectionLine.createManyAndReturn({ data: p.lines.map((l) => ({ confirmationId: saved.id, ...l })) });
  const replaced = [sig.pea !== undefined ? old?.peaSignatureKey : null, sig.company !== undefined ? old?.companySignatureKey : null].filter((k): k is string => !!k);
  return { id: saved.id, replaced };
}

const sentKey = (id: string) => `connection-sent:${id}:`;

export async function sendConnectionTx(tx: TX, id: string, summary: { companyName: string; regionCode: string; provinceName: string; lineCount: number }, now: Date): Promise<{ ok: true } | { message: string }> {
  const row = await tx.connectionConfirmation.findUnique({ where: { id }, select: { status: true } });
  if (!row) return { message: "ไม่พบใบยืนยันนี้" };
  if (row.status !== "DRAFT") return { message: LOCKED };
  await tx.connectionConfirmation.update({ where: { id }, data: { status: "SENT", sentAt: now } });
  const draft: NotificationDraft = {
    recipientUnit: "KBT",
    type: "CONNECTION_SENT",
    sendEmail: false,
    dedupeKey: `${sentKey(id)}${now.toISOString()}`,
    payload: { text: `${summary.companyName} — ใบยืนยันการเชื่อมต่อ ${summary.regionCode} ${summary.provinceName} (${summary.lineCount ? `${summary.lineCount} รายการ` : "แนบไฟล์"}) รอทำใบเสนอ`, todo: true, href: `/connections/${id}` },
  };
  const [kept] = dropMuted([draft], await loadMuted(tx));
  if (kept) await tx.notification.create({ data: { recipientUnit: kept.recipientUnit, type: kept.type, payload: kept.payload as Prisma.InputJsonObject, sendEmail: false, dedupeKey: kept.dedupeKey } });
  return { ok: true };
}

/** ถอนกลับเป็นร่าง (เฉพาะ SENT) — เหตุผลบันทึกใน audit ผ่าน reason ของ transaction */
export async function reopenConnectionTx(tx: TX, id: string): Promise<{ ok: true } | { message: string }> {
  const row = await tx.connectionConfirmation.findUnique({ where: { id }, select: { status: true } });
  if (!row) return { message: "ไม่พบใบยืนยันนี้" };
  if (row.status === "QUOTED") return { message: "จัดทำใบเสนอจากใบนี้แล้ว ถอนกลับไม่ได้" };
  if (row.status === "DRAFT") return { message: "ใบนี้เป็นร่างอยู่แล้ว" };
  await tx.connectionConfirmation.update({ where: { id }, data: { status: "DRAFT", sentAt: null } });
  await tx.notification.deleteMany({ where: { dedupeKey: { startsWith: sentKey(id) } } });
  return { ok: true };
}

/** ผูกใบเสนอที่สร้างจากใบนี้ (เรียกใน transaction เดียวกับการสร้างใบเสนอ) */
export async function markQuotedTx(tx: TX, id: string, quotationId: string): Promise<void> {
  const row = await tx.connectionConfirmation.findUnique({ where: { id }, select: { status: true, quotationId: true } });
  if (!row || row.status !== "SENT" || row.quotationId) return; // ไม่ผูกซ้ำ/ไม่ผูกร่าง
  await tx.connectionConfirmation.update({ where: { id }, data: { status: "QUOTED", quotationId } });
  await tx.notification.deleteMany({ where: { dedupeKey: { startsWith: sentKey(id) } } });
}

export async function deleteConnectionTx(tx: TX, id: string): Promise<{ keys: string[] } | { message: string }> {
  const row = await tx.connectionConfirmation.findUnique({ where: { id }, select: { status: true, peaSignatureKey: true, companySignatureKey: true } });
  if (!row) return { message: "ไม่พบใบยืนยันนี้" };
  if (row.status !== "DRAFT") return { message: "ลบได้เฉพาะใบที่ยังเป็นร่าง" };
  // ไฟล์แนบ: แถว Document ถูกลบตามใบ (cascade) แต่ไฟล์จริงใน storage ต้องให้ผู้เรียกลบหลัง commit
  const files = await tx.document.findMany({ where: { connectionId: id }, select: { fileKey: true } });
  await tx.connectionLine.deleteMany({ where: { confirmationId: id } });
  await tx.connectionConfirmation.delete({ where: { id } });
  return { keys: [row.peaSignatureKey, row.companySignatureKey, ...files.map((f) => f.fileKey)].filter((k): k is string => !!k) };
}
