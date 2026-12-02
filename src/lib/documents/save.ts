import type { DocumentKind } from "@/generated/prisma/enums";
import type { TX } from "@/lib/db";

export type PendingUpload = { key: string; fileName: string; mimeType: string; sizeBytes: number };

export type DocumentInput = PendingUpload & {
  kind: DocumentKind;
  annexNo: number | null;
  title: string | null;
  contractId: string;
  revisionId: string | null;
  uploadedBy: string;
  /** ไฟล์ของหลักประกันรายการนี้ (ไม่ส่ง = ไฟล์ของฉบับ) */
  guaranteeId?: string | null;
};

/** ข้อมูลไฟล์แนบที่ผู้เรียกส่งมา — contractId / revisionId / uploadedBy ระบบกำหนดเอง */
export type DocumentInputBase = Omit<DocumentInput, "contractId" | "revisionId" | "uploadedBy">;

export async function createDocumentTx(tx: TX, d: DocumentInput): Promise<{ id: string }> {
  if (d.kind === "ANNEX" && !(d.annexNo !== null && Number.isInteger(d.annexNo) && d.annexNo >= 1 && d.annexNo <= 8)) {
    throw new Error("ภาคผนวกต้องระบุเลขที่ 1–8");
  }
  if (d.revisionId) {
    const rev = await tx.contractRevision.findFirst({ where: { id: d.revisionId, contractId: d.contractId }, select: { id: true } });
    if (!rev) throw new Error("ฉบับสัญญาไม่อยู่ในสัญญานี้");
  }
  return tx.document.create({
    data: {
      kind: d.kind,
      annexNo: d.kind === "ANNEX" ? d.annexNo : null,
      title: d.title,
      fileKey: d.key,
      guaranteeId: d.guaranteeId ?? null,
      fileName: d.fileName,
      mimeType: d.mimeType,
      sizeBytes: d.sizeBytes,
      uploadedBy: d.uploadedBy,
      contractId: d.contractId,
      revisionId: d.revisionId,
    },
    select: { id: true },
  });
}

/** ลบแถวเอกสาร — ผู้เรียกต้องลบไฟล์จริง *หลัง* transaction commit */
export async function deleteDocumentTx(tx: TX, id: string): Promise<{ fileKey: string } | null> {
  const doc = await tx.document.findUnique({ where: { id }, select: { fileKey: true } });
  if (!doc) return null;
  await tx.document.delete({ where: { id } });
  return { fileKey: doc.fileKey };
}
