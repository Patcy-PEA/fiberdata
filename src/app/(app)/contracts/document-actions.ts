"use server";

import { refresh } from "next/cache";
import { auditedTransaction } from "@/lib/audit";
import { DocumentKind } from "@/generated/prisma/enums";
import { newFileKey, getStorage } from "@/lib/files/storage";
import { NO_PERMISSION_MESSAGE, requireKbt } from "@/lib/documents/guard";
import { createDocumentTx, deleteDocumentTx, type PendingUpload } from "@/lib/documents/save";
import { validateUpload } from "@/lib/documents/upload";

export type DocFormState = { ok?: boolean; message?: string; upload?: PendingUpload };

const NO_PERMISSION: DocFormState = { message: NO_PERMISSION_MESSAGE };

/** ตรวจ + เก็บไฟล์จากฟอร์ม — คืน PendingUpload หรือข้อความผิดพลาด */
async function storeFile(fd: FormData): Promise<{ upload: PendingUpload } | { message: string }> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { message: "กรุณาเลือกไฟล์" };
  const check = validateUpload({ name: file.name, type: file.type, size: file.size });
  if (!check.ok) return { message: check.message };
  const key = newFileKey(check.ext);
  await getStorage().put(key, new Uint8Array(await file.arrayBuffer()), file.type);
  return { upload: { key, fileName: file.name, mimeType: file.type, sizeBytes: file.size } };
}

/** อัปโหลดไฟล์ไว้ก่อน (ยังไม่ผูกกับเอกสาร) — ใช้กับฟอร์มสร้าง/แก้ไขสัญญา */
export async function uploadPending(_prev: DocFormState, fd: FormData): Promise<DocFormState> {
  if (!(await requireKbt())) return NO_PERMISSION;
  const r = await storeFile(fd);
  if ("message" in r) return { message: r.message };
  return { ok: true, upload: r.upload };
}

/** แนบเอกสารกับสัญญาที่มีอยู่ */
export async function attachDocument(contractId: string, _prev: DocFormState, fd: FormData): Promise<DocFormState> {
  const actor = await requireKbt("แนบเอกสาร");
  if (!actor) return NO_PERMISSION;

  const kindRaw = String(fd.get("kind") ?? "");
  if (!(Object.values(DocumentKind) as string[]).includes(kindRaw)) return { message: "ประเภทเอกสารไม่ถูกต้อง" };
  const kind = kindRaw as DocumentKind;
  const annexNo = kind === "ANNEX" ? Number(fd.get("annexNo")) : null;
  if (kind === "ANNEX" && !(Number.isInteger(annexNo) && annexNo! >= 1 && annexNo! <= 8)) return { message: "กรุณาระบุเลขที่ภาคผนวก 1–8" };
  const revisionId = String(fd.get("revisionId") ?? "") || null;
  // title = ชื่อประเภทที่ระบุเอง ใช้กับ "อื่น ๆ" เท่านั้น
  const title = kind === "OTHER" ? String(fd.get("title") ?? "").trim().slice(0, 200) || null : null;

  const stored = await storeFile(fd);
  if ("message" in stored) return { message: stored.message };

  try {
    await auditedTransaction(actor, (tx) =>
      createDocumentTx(tx, { ...stored.upload, kind, annexNo, title, contractId, revisionId, uploadedBy: actor.actor }),
    );
  } catch (e) {
    await getStorage().delete(stored.upload.key).catch(() => {});
    return { message: e instanceof Error ? e.message : "แนบเอกสารไม่สำเร็จ" };
  }
  refresh();
  return { ok: true };
}

export async function deleteDocument(documentId: string): Promise<DocFormState> {
  const actor = await requireKbt("ลบเอกสาร");
  if (!actor) return NO_PERMISSION;
  const removed = await auditedTransaction(actor, (tx) => deleteDocumentTx(tx, documentId));
  if (!removed) return { message: "ไม่พบเอกสาร" };
  // แถวถูกลบไปแล้ว — ลบไฟล์ไม่สำเร็จไม่ควรทำให้ action ล้ม (ไฟล์ค้างเก็บกวาดภายหลังได้)
  await getStorage().delete(removed.fileKey).catch((e: unknown) => console.error("deleteDocument: ลบไฟล์ไม่สำเร็จ", removed.fileKey, e));
  refresh();
  return { ok: true };
}
