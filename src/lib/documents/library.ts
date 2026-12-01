import { db, type TX } from "@/lib/db";
import type { PendingUpload } from "./save";

/** คลังเอกสารกลาง (หน้า "เอกสาร") = Document kind LIBRARY ที่ไม่ผูกกับสัญญา/สถานที่ใด; title = ชื่อที่แสดง (เปลี่ยนได้ ไม่แตะ key ใน storage) */
export type LibraryDoc = { id: string; title: string; fileName: string; mimeType: string | null; sizeBytes: number | null; uploadedAt: Date; uploadedBy: string };

export type LibraryResult<T = object> = ({ ok: true } & T) | { error: string };

export const TITLE_MAX = 200;
const MISSING = { error: "ไม่พบเอกสารนี้ อาจถูกลบไปแล้ว" };

/** ชื่อเอกสาร: ตัดช่องว่าง ห้ามว่าง ไม่เกิน 200 ตัวอักษร */
export function parseTitle(raw: unknown): { ok: true; title: string } | { ok: false; error: string } {
  const title = typeof raw === "string" ? raw.trim().replace(/\s+/g, " ") : "";
  if (!title) return { ok: false, error: "กรุณากรอกชื่อเอกสาร" };
  if (title.length > TITLE_MAX) return { ok: false, error: `ชื่อเอกสารยาวเกิน ${TITLE_MAX} ตัวอักษร` };
  return { ok: true, title };
}

/** ชื่อเริ่มต้นจากชื่อไฟล์ (ตัดนามสกุล) เมื่อผู้ใช้ไม่กรอกชื่อ */
export const defaultTitle = (fileName: string) => fileName.replace(/\.[^.]+$/, "");

export async function addLibraryDocTx(tx: TX, f: PendingUpload, title: string, uploadedBy: string): Promise<{ id: string }> {
  return tx.document.create({
    data: { kind: "LIBRARY", title, fileKey: f.key, fileName: f.fileName, mimeType: f.mimeType, sizeBytes: f.sizeBytes, uploadedBy },
    select: { id: true },
  });
}

const find = (tx: TX, id: string) => tx.document.findFirst({ where: { id, kind: "LIBRARY" }, select: { id: true, fileKey: true } });

export async function renameLibraryDocTx(tx: TX, id: string, title: string): Promise<LibraryResult> {
  if (!(await find(tx, id))) return MISSING;
  await tx.document.update({ where: { id }, data: { title } });
  return { ok: true };
}

export async function deleteLibraryDocTx(tx: TX, id: string): Promise<LibraryResult<{ fileKey: string }>> {
  const doc = await find(tx, id);
  if (!doc) return MISSING;
  await tx.document.delete({ where: { id } });
  return { ok: true, fileKey: doc.fileKey };
}

export async function listLibraryDocs(): Promise<LibraryDoc[]> {
  const rows = await db.document.findMany({
    where: { kind: "LIBRARY" },
    orderBy: { uploadedAt: "desc" },
    select: { id: true, title: true, fileName: true, mimeType: true, sizeBytes: true, uploadedAt: true, uploadedBy: true },
  });
  return rows.map((r) => ({ ...r, title: r.title ?? defaultTitle(r.fileName) }));
}
