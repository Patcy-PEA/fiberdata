/** ไฟล์เอกสารแนบของใบเสนอ — Document.quotationId (kind OTHER), แนบได้หลายไฟล์ */
import type { TX } from "@/lib/db";
import type { PendingUpload } from "@/lib/documents/save";

type Saved<T = object> = ({ ok: true } & T) | { message: string };
const MISSING = { message: "ไม่พบใบเสนอนี้ อาจถูกลบไปแล้ว" } as const;
const NO_FILE = { message: "ไม่พบไฟล์นี้ อาจถูกลบไปแล้ว" } as const;

const live = (tx: TX, id: string) => tx.quotation.findUnique({ where: { id }, select: { id: true } });
const own = (tx: TX, quotationId: string, documentId: string) => tx.document.findFirst({ where: { id: documentId, quotationId }, select: { fileKey: true } });

export async function attachQuotationFilesTx(tx: TX, quotationId: string, files: PendingUpload[], title: string | null, uploadedBy: string): Promise<Saved<{ count: number }>> {
  if (!(await live(tx, quotationId))) return MISSING;
  for (const f of files) {
    await tx.document.create({ data: { kind: "OTHER", title, fileKey: f.key, fileName: f.fileName, mimeType: f.mimeType, sizeBytes: f.sizeBytes, uploadedBy, quotationId } });
  }
  return { ok: true, count: files.length };
}

export async function updateQuotationFileTx(tx: TX, quotationId: string, documentId: string, title: string | null): Promise<Saved> {
  if (!(await own(tx, quotationId, documentId))) return NO_FILE;
  await tx.document.update({ where: { id: documentId }, data: { title } });
  return { ok: true };
}

/** คืน fileKey ให้ผู้เรียกลบไฟล์จริงหลัง commit */
export async function deleteQuotationFileTx(tx: TX, quotationId: string, documentId: string): Promise<Saved<{ fileKey: string }>> {
  const doc = await own(tx, quotationId, documentId);
  if (!doc) return NO_FILE;
  await tx.document.delete({ where: { id: documentId } });
  return { ok: true, fileKey: doc.fileKey };
}
