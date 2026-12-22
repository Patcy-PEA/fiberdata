/** ไฟล์แนบของใบยืนยันการเชื่อมต่อ (เช่น ฟอร์มที่บริษัทกรอกแล้ว) — Document.connectionId (kind OTHER), แนบได้หลายไฟล์ */
import type { TX } from "@/lib/db";
import type { PendingUpload } from "@/lib/documents/save";

type Saved<T = object> = ({ ok: true } & T) | { message: string };
const MISSING = { message: "ไม่พบใบยืนยันนี้ อาจถูกลบไปแล้ว" } as const;
const LOCKED = { message: "แนบหรือแก้ไฟล์ได้เฉพาะใบที่ยังเป็นร่าง" } as const;
const NO_FILE = { message: "ไม่พบไฟล์นี้ อาจถูกลบไปแล้ว" } as const;

/** ใบต้องยังอยู่และยังเป็นร่าง — ใบที่ส่งแล้วถือเป็นเอกสารที่ปิดแล้ว */
async function draftOnly(tx: TX, id: string) {
  const c = await tx.connectionConfirmation.findUnique({ where: { id }, select: { status: true } });
  if (!c) return MISSING;
  return c.status === "DRAFT" ? null : LOCKED;
}
const own = (tx: TX, connectionId: string, documentId: string) => tx.document.findFirst({ where: { id: documentId, connectionId }, select: { fileKey: true } });

export async function attachConnectionFilesTx(tx: TX, connectionId: string, files: PendingUpload[], title: string | null, uploadedBy: string): Promise<Saved<{ count: number }>> {
  const blocked = await draftOnly(tx, connectionId);
  if (blocked) return blocked;
  for (const f of files) {
    await tx.document.create({ data: { kind: "OTHER", title, fileKey: f.key, fileName: f.fileName, mimeType: f.mimeType, sizeBytes: f.sizeBytes, uploadedBy, connectionId } });
  }
  return { ok: true, count: files.length };
}

export async function updateConnectionFileTx(tx: TX, connectionId: string, documentId: string, title: string | null): Promise<Saved> {
  const blocked = await draftOnly(tx, connectionId);
  if (blocked) return blocked;
  if (!(await own(tx, connectionId, documentId))) return NO_FILE;
  await tx.document.update({ where: { id: documentId }, data: { title } });
  return { ok: true };
}

/** คืน fileKey ให้ผู้เรียกลบไฟล์จริงหลัง commit */
export async function deleteConnectionFileTx(tx: TX, connectionId: string, documentId: string): Promise<Saved<{ fileKey: string }>> {
  const blocked = await draftOnly(tx, connectionId);
  if (blocked) return blocked;
  const doc = await own(tx, connectionId, documentId);
  if (!doc) return NO_FILE;
  await tx.document.delete({ where: { id: documentId } });
  return { ok: true, fileKey: doc.fileKey };
}
