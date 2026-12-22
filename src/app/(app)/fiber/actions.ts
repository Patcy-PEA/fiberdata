"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { PendingUpload } from "@/lib/documents/save";
import { validateUpload } from "@/lib/documents/upload";
import { getStorage, newFileKey } from "@/lib/files/storage";
import {
  addOtdrTx,
  assignLineCoresTx,
  attachSegmentFileTx,
  createSegmentTx,
  deleteLossTx,
  deleteOtdrTx,
  deleteSegmentFileTx,
  deleteSegmentTx,
  setCoreStatusesTx,
  setCoreStatusTx,
  updateSegmentFileTx,
  updateSegmentTx,
  type Saved,
} from "@/lib/fiber/save";
import { parseCoreNumbers, parseCoreStatus, parseDocTitle, parseOtdr, parseSegment, type FieldErrors } from "@/lib/fiber/validate";

/** ผลของ action ที่ใช้กับ useActionState */
export type FormState = { ok?: boolean; errors?: FieldErrors; message?: string; values?: Record<string, string> };

const KBT_ONLY: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การเพิ่ม/แก้ไขเส้นทาง แนบไฟล์ และกำหนดสถานะ core ทำได้เฉพาะ กบท." };
const ASSIGN_ONLY: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การระบุเลข core ทำได้เฉพาะ กบท. และ กบข./กดส." };
const TECH_ONLY: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การระบุเลข core และบันทึกผล OTDR ทำได้เฉพาะ กบท. กบข. และกดส." };
const FAILED: FormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };

/**
 * REQUIREMENTS §2
 * - กบท.: เพิ่ม/แก้ไข/ลบเส้นทาง Fiber, กำหนดสถานะ core รายแกน
 * - กบข./กดส.: ระบุหมายเลข core ที่ใช้งานจริงต่อสัญญา, บันทึกผลทดสอบ OTDR
 */
async function actorOf(role: "KBT" | "TECH" | ("KBT" | "TECH")[]) {
  const user = await getCurrentUser();
  if (!(Array.isArray(role) ? role : [role]).some((r) => r === user.role)) return null;
  return { actor: user.id, role: user.role, unit: user.unit };
}

const valuesOf = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => !k.startsWith("$") && typeof v === "string")) as Record<string, string>;

const todayBangkok = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

/** แปลงผลจาก tx เป็น FormState (คงค่าที่กรอกไว้เมื่อไม่ผ่าน) */
function stateOf(result: Saved | undefined, fd?: FormData): FormState {
  if (!result) return FAILED;
  if ("errors" in result) return { errors: result.errors, values: fd && valuesOf(fd) };
  if ("message" in result) return { message: result.message, values: fd && valuesOf(fd) };
  return { ok: true };
}

/** ตรวจ + เก็บไฟล์จากฟอร์ม (PDF/JPG/PNG ไม่เกิน 25 MB) — ชื่อไฟล์ของผู้ใช้ไม่ถูกใช้สร้าง key */
async function storeFile(fd: FormData): Promise<{ upload: PendingUpload } | { error: string }> {
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "กรุณาเลือกไฟล์" };
  const check = validateUpload({ name: file.name, type: file.type, size: file.size });
  if (!check.ok) return { error: check.message };
  const key = newFileKey(check.ext);
  await getStorage().put(key, new Uint8Array(await file.arrayBuffer()), file.type);
  return { upload: { key, fileName: file.name, mimeType: file.type, sizeBytes: file.size } };
}

/** ลบไฟล์จริงหลัง transaction commit — ไม่สำเร็จไม่ทำให้ action ล้ม (ไฟล์ค้างเก็บกวาดได้ด้วย files:cleanup) */
const removeFile = (key: string) => getStorage().delete(key).catch((e: unknown) => console.error("ลบไฟล์ไม่สำเร็จ", key, e));

const logged = (what: string) => (e: unknown) => {
  console.error(`${what} failed`, e);
  return undefined;
};

export async function createSegment(_prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const parsed = parseSegment(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, (tx) => createSegmentTx(tx, parsed.data)).catch(logged("createSegment"));
  if (!result || !("ok" in result)) return stateOf(result, fd);
  redirect(`/fiber/${result.id}`);
}

export async function updateSegment(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const parsed = parseSegment(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, (tx) => updateSegmentTx(tx, id, parsed.data)).catch(logged("updateSegment"));
  if (!result || !("ok" in result)) return stateOf(result, fd);
  redirect(`/fiber/${id}`);
}

/** ลบเส้นทางที่ยังไม่ถูกใช้ (กรณีกรอกผิด) */
export async function deleteSegment(id: string): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบเส้นทาง" }, (tx) => deleteSegmentTx(tx, id)).catch(logged("deleteSegment"));
  if (!result || !("ok" in result)) return stateOf(result);
  redirect("/fiber");
}

export async function setCoreStatus(segmentId: string, coreNumber: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const parsed = parseCoreStatus(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  // เหตุผลบันทึกใน audit log ด้วย
  const result = await auditedTransaction({ ...actor, reason: parsed.data.statusReason ?? undefined }, (tx) => setCoreStatusTx(tx, segmentId, coreNumber, parsed.data)).catch(
    logged("setCoreStatus"),
  );
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

/** กำหนดสถานะหลาย core พร้อมกัน (เหตุผล/ผู้ใช้งานชุดเดียวกัน) */
export async function setCoreStatuses(segmentId: string, numbers: number[], _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const parsed = parseCoreStatus(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction({ ...actor, reason: parsed.data.statusReason ?? undefined }, (tx) => setCoreStatusesTx(tx, segmentId, [...new Set(numbers)], parsed.data)).catch(
    logged("setCoreStatuses"),
  );
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

/** ยกเลิกการใช้งาน core ที่ กฟภ. ใช้เอง/ชำรุด → ว่าง — ต้องมีเหตุผล (เข้า audit log) */
export async function releaseInternalCore(segmentId: string, coreNumber: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const note = String(fd.get("note") ?? "").replace(/\r\n/g, "\n").trim();
  if (!note) return { errors: { note: "ระบุเหตุผลที่ยกเลิกการใช้งาน" } };
  if (note.length > 500) return { errors: { note: "เหตุผลยาวเกิน 500 ตัวอักษร" } };
  const result = await auditedTransaction({ ...actor, reason: `ยกเลิกการใช้งาน: ${note}` }, (tx) => setCoreStatusTx(tx, segmentId, coreNumber, { status: "FREE", statusReason: null, usedBy: null, usedSince: null })).catch(
    logged("releaseInternalCore"),
  );
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

export async function assignLineCores(segmentId: string, lineItemId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  // กบท. ระบุเลข core เองได้ด้วย (นอกจาก กบข./กดส.)
  const actor = await actorOf(["TECH", "KBT"]);
  if (!actor) return ASSIGN_ONLY;
  const raw = fd.get("cores");
  const numbers = parseCoreNumbers(typeof raw === "string" ? raw : "");
  if (!numbers) return { errors: { cores: "รูปแบบเลข core ไม่ถูกต้อง (เช่น 4, 11 หรือ 16-19)" }, values: valuesOf(fd) };

  const result = await auditedTransaction(actor, (tx) => assignLineCoresTx(tx, segmentId, lineItemId, numbers)).catch(logged("assignLineCores"));
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

/** บันทึกผล OTDR: ไฟล์ (บังคับ) + วันที่ทดสอบ + ค่า Loss ราย core (ไม่บังคับ, ฟิลด์ซ้ำ lossCore/lossDb) */
export async function addOtdr(segmentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf(["TECH", "KBT"]);
  if (!actor) return TECH_ONLY;
  const seg = await db.fiberSegment.findFirst({ where: { id: segmentId, deletedAt: null }, select: { totalCores: true } });
  if (!seg) return { message: "ไม่พบเส้นทางนี้ อาจถูกลบไปแล้ว" };
  const strings = (k: string) => fd.getAll(k).map((v) => (typeof v === "string" ? v : ""));
  const parsed = parseOtdr({ measuredAt: String(fd.get("measuredAt") ?? ""), cores: strings("lossCore"), dbs: strings("lossDb") }, todayBangkok(), seg.totalCores);
  const file = fd.get("file");
  const errors: FieldErrors = parsed.ok ? {} : { ...parsed.errors };
  if (!(file instanceof File) || file.size === 0) errors.file = "กรุณาแนบไฟล์ผล OTDR";
  if (!parsed.ok || Object.keys(errors).length) return { errors };

  const stored = await storeFile(fd);
  if ("error" in stored) return { errors: { file: stored.error } };
  const result = await auditedTransaction({ ...actor, reason: "บันทึกผล OTDR" }, (tx) => addOtdrTx(tx, segmentId, parsed.data, stored.upload, actor.actor)).catch(logged("addOtdr"));
  if (!result || !("ok" in result)) {
    await removeFile(stored.upload.key);
    return stateOf(result);
  }
  refresh();
  return { ok: true };
}

export async function deleteOtdr(segmentId: string, documentId: string): Promise<FormState> {
  const actor = await actorOf(["TECH", "KBT"]);
  if (!actor) return TECH_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบผล OTDR ที่บันทึกผิด" }, (tx) => deleteOtdrTx(tx, segmentId, documentId)).catch(logged("deleteOtdr"));
  if (!result || !("ok" in result)) return stateOf(result);
  await removeFile(result.fileKey);
  refresh();
  return { ok: true };
}

/** แนบไฟล์เอกสาร/รูปที่เกี่ยวข้องกับเส้นทาง (กบท.) */
export async function attachSegmentFile(segmentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const stored = await storeFile(fd);
  if ("error" in stored) return { errors: { file: stored.error }, values: valuesOf(fd) };

  const result = await auditedTransaction({ ...actor, reason: "แนบไฟล์เส้นทาง" }, (tx) => attachSegmentFileTx(tx, segmentId, stored.upload, parsed.data.title, actor.actor)).catch(
    logged("attachSegmentFile"),
  );
  if (!result || !("ok" in result)) {
    await removeFile(stored.upload.key);
    return stateOf(result, fd);
  }
  refresh();
  return { ok: true };
}

/** กบท. แก้คำอธิบายของไฟล์แนบ (ไฟล์เดิมไม่เปลี่ยน) */
export async function updateSegmentFile(segmentId: string, documentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };

  const result = await auditedTransaction({ ...actor, reason: "แก้คำอธิบายไฟล์แนบของเส้นทาง" }, (tx) => updateSegmentFileTx(tx, segmentId, documentId, parsed.data.title)).catch(
    logged("updateSegmentFile"),
  );
  if (!result || !("ok" in result)) return stateOf(result, fd);
  refresh();
  return { ok: true };
}

export async function deleteSegmentFile(segmentId: string, documentId: string): Promise<FormState> {
  const actor = await actorOf("KBT");
  if (!actor) return KBT_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบไฟล์แนบของเส้นทาง" }, (tx) => deleteSegmentFileTx(tx, segmentId, documentId)).catch(logged("deleteSegmentFile"));
  if (!result || !("ok" in result)) return stateOf(result);
  await removeFile(result.fileKey);
  refresh();
  return { ok: true };
}

export async function deleteLoss(segmentId: string, lossId: string): Promise<FormState> {
  const actor = await actorOf(["TECH", "KBT"]);
  if (!actor) return TECH_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบผลทดสอบที่บันทึกผิด" }, (tx) => deleteLossTx(tx, segmentId, lossId)).catch(logged("deleteLoss"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}
