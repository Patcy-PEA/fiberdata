"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import type { PendingUpload } from "@/lib/documents/save";
import { validateUpload } from "@/lib/documents/upload";
import { getStorage, newFileKey } from "@/lib/files/storage";
import {
  addAssetTx,
  attachSiteFileTx,
  createSiteTx,
  deleteAssetTx,
  deleteSiteTx,
  deleteSiteFileTx,
  markDistinctTx,
  mergeSitesTx,
  updateAssetTx,
  updateMaintenanceTx,
  updateSiteFileTx,
  updateSiteTx,
  type Saved,
} from "@/lib/sites/save";
import { parseAsset, parseDocTitle, parseMaintenance, parseSite, type FieldErrors } from "@/lib/sites/validate";

/** ผลของ action ที่ใช้กับ useActionState */
export type FormState = { ok?: boolean; errors?: FieldErrors; message?: string; values?: Record<string, string> };

const READ_ONLY: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การเพิ่ม/แก้ไขข้อมูลสถานที่ ทรัพย์สิน และไฟล์แนบ ทำได้เฉพาะ กบท. และ กบข./กดส." };
const FAILED: FormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };
const MAX_FILES = 10;

/** สิทธิ์หน้าสถานที่: กบท. และ กบข./กดส. (เจ้าหน้าที่เขต) แก้ไขได้ ผู้บริหารดูอย่างเดียว */
async function editor() {
  const user = await getCurrentUser();
  if (user.role !== "KBT" && user.role !== "TECH") return null;
  return { actor: user.id, role: user.role, unit: user.unit };
}

const valuesOf = (fd: FormData) => Object.fromEntries([...fd.entries()].filter(([k, v]) => !k.startsWith("$") && typeof v === "string")) as Record<string, string>;

function stateOf(result: Saved | undefined, fd?: FormData): FormState {
  if (!result) return FAILED;
  if ("errors" in result) return { errors: result.errors, values: fd && valuesOf(fd) };
  if ("message" in result) return { message: result.message, values: fd && valuesOf(fd) };
  return { ok: true };
}

const logged = (what: string) => (e: unknown) => {
  console.error(`${what} failed`, e);
  return undefined;
};

/** ลบไฟล์จริงหลัง transaction — ไม่สำเร็จไม่ทำให้ action ล้ม (เก็บกวาดได้ด้วย files:cleanup) */
const removeFiles = (keys: string[]) =>
  Promise.all(keys.map((key) => getStorage().delete(key).catch((e: unknown) => console.error("ลบไฟล์ไม่สำเร็จ", key, e))));

/** ตรวจ + เก็บไฟล์จากฟอร์ม (PDF/JPG/PNG ไม่เกิน 25 MB ต่อไฟล์) — ไฟล์ใดไม่ผ่าน ไม่เก็บสักไฟล์ */
async function storeFiles(fd: FormData, field: string, required: boolean): Promise<{ uploads: PendingUpload[] } | { error: string }> {
  const files = fd.getAll(field).filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length === 0) return required ? { error: "กรุณาเลือกไฟล์" } : { uploads: [] };
  if (files.length > MAX_FILES) return { error: `แนบได้ครั้งละไม่เกิน ${MAX_FILES} ไฟล์` };
  const checks = files.map((f) => ({ f, check: validateUpload({ name: f.name, type: f.type, size: f.size }) }));
  const bad = checks.find((c) => !c.check.ok);
  if (bad && !bad.check.ok) return { error: files.length > 1 ? `${bad.f.name}: ${bad.check.message}` : bad.check.message };
  const uploads: PendingUpload[] = [];
  for (const { f, check } of checks) {
    if (!check.ok) continue;
    const key = newFileKey(check.ext);
    await getStorage().put(key, new Uint8Array(await f.arrayBuffer()), f.type);
    uploads.push({ key, fileName: f.name, mimeType: f.type, sizeBytes: f.size });
  }
  return { uploads };
}

// ───────────── สถานที่ ─────────────

export async function createSite(_prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseSite(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const result = await auditedTransaction({ ...actor, reason: "เพิ่มสถานที่" }, (tx) => createSiteTx(tx, parsed.data)).catch(logged("createSite"));
  if (!result || !("ok" in result)) return stateOf(result, fd);
  redirect(`/sites/${result.id}`);
}

export async function updateSite(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseSite(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const result = await auditedTransaction({ ...actor, reason: "แก้ไขข้อมูลสถานที่" }, (tx) => updateSiteTx(tx, id, parsed.data)).catch(logged("updateSite"));
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

/** ลบสถานที่ที่ไม่มีใครใช้ · มีสัญญา/ไฟล์อ้างถึง → ซ่อน — backToList: จากหน้ารายละเอียดให้กลับไปหน้ารายการ */
export async function deleteSite(id: string, backToList: boolean): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบ/ซ่อนสถานที่" }, (tx) => deleteSiteTx(tx, id)).catch(logged("deleteSite"));
  if (!result || !("ok" in result)) return stateOf(result);
  if (backToList) redirect("/sites");
  refresh();
  return { ok: true };
}

export async function updateMaintenance(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseMaintenance(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const result = await auditedTransaction({ ...actor, reason: "แก้ไขข้อมูลการบำรุงรักษา" }, (tx) => updateMaintenanceTx(tx, id, parsed.data.maintenanceNote, actor.actor)).catch(
    logged("updateMaintenance"),
  );
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

// ───────────── ทรัพย์สิน ─────────────

export async function addAsset(siteId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseAsset(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const stored = await storeFiles(fd, "files", false);
  if ("error" in stored) return { errors: { files: stored.error }, values: valuesOf(fd) };

  const result = await auditedTransaction({ ...actor, reason: "เพิ่มทรัพย์สินในสถานที่" }, (tx) => addAssetTx(tx, siteId, parsed.data, stored.uploads, actor.actor)).catch(logged("addAsset"));
  if (!result || !("ok" in result)) {
    await removeFiles(stored.uploads.map((u) => u.key));
    return stateOf(result, fd);
  }
  refresh();
  return { ok: true };
}

export async function updateAsset(siteId: string, assetId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseAsset(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const result = await auditedTransaction({ ...actor, reason: "แก้ไขทรัพย์สินในสถานที่" }, (tx) => updateAssetTx(tx, siteId, assetId, parsed.data)).catch(logged("updateAsset"));
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

export async function deleteAsset(siteId: string, assetId: string): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบทรัพย์สินในสถานที่" }, (tx) => deleteAssetTx(tx, siteId, assetId)).catch(logged("deleteAsset"));
  if (!result || !("ok" in result)) return stateOf(result);
  await removeFiles(result.fileKeys);
  refresh();
  return { ok: true };
}

// ───────────── ไฟล์ ─────────────

/** แนบไฟล์ (เลือกได้หลายไฟล์) — assetId ว่าง = เอกสารการบำรุงรักษา */
export async function attachSiteFiles(siteId: string, assetId: string | null, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const stored = await storeFiles(fd, "files", true);
  if ("error" in stored) return { errors: { files: stored.error }, values: valuesOf(fd) };

  const reason = assetId ? "แนบไฟล์ทรัพย์สินในสถานที่" : "แนบเอกสารการบำรุงรักษา";
  const result = await auditedTransaction({ ...actor, reason }, async (tx) => {
    for (const u of stored.uploads) {
      const r = await attachSiteFileTx(tx, siteId, assetId, u, parsed.data.title, actor.actor);
      if (!("ok" in r)) return r;
    }
    return { ok: true as const };
  }).catch(logged("attachSiteFiles"));
  if (!result || !("ok" in result)) {
    await removeFiles(stored.uploads.map((u) => u.key));
    return stateOf(result, fd);
  }
  refresh();
  return { ok: true };
}

export async function updateSiteFile(siteId: string, documentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors, values: valuesOf(fd) };
  const result = await auditedTransaction({ ...actor, reason: "แก้คำอธิบายไฟล์แนบของสถานที่" }, (tx) => updateSiteFileTx(tx, siteId, documentId, parsed.data.title)).catch(
    logged("updateSiteFile"),
  );
  if (result && "ok" in result) refresh();
  return stateOf(result, fd);
}

export async function deleteSiteFile(siteId: string, documentId: string): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ลบไฟล์แนบของสถานที่" }, (tx) => deleteSiteFileTx(tx, siteId, documentId)).catch(logged("deleteSiteFile"));
  if (!result || !("ok" in result)) return stateOf(result);
  await removeFiles([result.fileKey]);
  refresh();
  return { ok: true };
}

// ───────────── สถานที่ซ้ำ ─────────────

/** รวมสถานที่ fromId เข้ากับสถานที่นี้ (keepId) — ชื่อของ fromId เก็บเป็นชื่ออื่น */
export async function mergeSites(keepId: string, fromId: string): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "รวมสถานที่ที่ซ้ำกัน" }, (tx) => mergeSitesTx(tx, keepId, fromId)).catch(logged("mergeSites"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

export async function markDistinct(siteId: string, otherId: string): Promise<FormState> {
  const actor = await editor();
  if (!actor) return READ_ONLY;
  const result = await auditedTransaction({ ...actor, reason: "ยืนยันว่าไม่ใช่สถานที่เดียวกัน" }, (tx) => markDistinctTx(tx, siteId, otherId, actor.actor)).catch(logged("markDistinct"));
  if (result && "ok" in result) refresh();
  return stateOf(result);
}
