"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { canManageConnection } from "@/lib/connections/permissions";
import { attachConnectionFilesTx, deleteConnectionFileTx, updateConnectionFileTx } from "@/lib/connections/files";
import type { PendingUpload } from "@/lib/documents/save";
import { validateUpload } from "@/lib/documents/upload";
import { parseDocTitle } from "@/lib/fiber/validate";
import { deleteConnectionTx, reopenConnectionTx, saveConnectionTx, sendConnectionTx, type SigKeys } from "@/lib/connections/save";
import { emptyConnection, parseConnection, type ConnectionDraft, type FieldErrors, type SignatureInput } from "@/lib/connections/validate";
import { getStorage, newFileKey } from "@/lib/files/storage";

export type ConnectionFormState = { errors?: FieldErrors; message?: string };

const NO_PERMISSION: ConnectionFormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว" };
const FAILED: ConnectionFormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };

async function actorFor(reason: string) {
  const user = await getCurrentUser();
  if (!canManageConnection(user)) return null;
  return { actor: user.id, role: user.role, unit: user.unit, reason };
}

function draftOf(fd: FormData): ConnectionDraft | null {
  try {
    const d = JSON.parse(String(fd.get("payload") ?? "")) as ConnectionDraft;
    return d && Array.isArray(d.lines) ? d : null;
  } catch {
    return null;
  }
}

const removeFile = (key: string) => getStorage().delete(key).catch((e: unknown) => console.error("ลบไฟล์ลายเซ็นไม่สำเร็จ", key, e));

/** เก็บภาพลายเซ็นใหม่ลง storage (ตรวจชนิด/ขนาดแล้วใน parseConnection) — undefined คงเดิม, null ลบ, string = key ใหม่ */
async function storeSignature(s: SignatureInput): Promise<{ key: string | null | undefined; created: string | null }> {
  if (s.dataUrl) {
    const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(s.dataUrl);
    if (!m) return { key: undefined, created: null };
    const key = newFileKey(m[1] === "png" ? "png" : "jpg");
    await getStorage().put(key, new Uint8Array(Buffer.from(m[2], "base64")), `image/${m[1]}`);
    return { key, created: key };
  }
  return { key: s.clear ? null : undefined, created: null };
}

async function save(id: string | null, intent: "draft" | "send", fd: FormData): Promise<ConnectionFormState> {
  const actor = await actorFor(intent === "send" ? "ส่งใบยืนยันการเชื่อมต่อให้ กบท." : id ? "แก้ไขใบยืนยันการเชื่อมต่อ" : "สร้างใบยืนยันการเชื่อมต่อ");
  if (!actor) return NO_PERMISSION;
  const d = draftOf(fd);
  if (!d) return FAILED;
  // แนบไฟล์ที่บริษัทกรอกมาแล้ว = ส่งได้โดยไม่ต้องกรอกรายการบริการ (ไฟล์คือตัวเอกสาร)
  const hasFile = id ? (await db.document.count({ where: { connectionId: id } })) > 0 : false;
  const r = parseConnection(d, intent, { hasFile });
  if (!r.ok) return { errors: r.errors, message: "กรอกข้อมูลให้ครบก่อน — ดูช่องที่ขึ้นสีแดง" };
  const [pea, company] = await Promise.all([storeSignature(r.data.peaSignature), storeSignature(r.data.companySignature)]).catch((e: unknown) => {
    console.error("storeSignature failed", e);
    return [null, null] as const;
  });
  if (!pea || !company) return FAILED;
  const created = [pea.created, company.created].filter((k): k is string => !!k);
  const sig: SigKeys = { pea: pea.key, company: company.key };
  const out = await auditedTransaction(actor, async (tx) => {
    const saved = await saveConnectionTx(tx, id, r.data, sig, actor.actor);
    if ("message" in saved) return saved;
    if (intent === "send") {
      const region = await tx.region.findUnique({ where: { id: r.data.regionId }, select: { code: true } });
      const sent = await sendConnectionTx(tx, saved.id, { companyName: r.data.companyName, regionCode: region?.code ?? "", provinceName: r.data.provinceName, lineCount: r.data.lines.length }, new Date());
      if ("message" in sent) throw new Error(sent.message);
    }
    return saved;
  }).catch((e: unknown) => {
    console.error("saveConnection failed", id, e);
    return null;
  });
  if (!out || "message" in out) {
    await Promise.all(created.map(removeFile));
    return out ? { message: out.message } : FAILED;
  }
  await Promise.all(out.replaced.map(removeFile));
  redirect(`/connections/${out.id}`);
}

/** id ว่าง = สร้างใหม่ */
export async function saveConnectionDraft(id: string | null, _prev: ConnectionFormState, fd: FormData) {
  return save(id, "draft", fd);
}

/** บันทึกแล้วส่งให้ กบท. ใน transaction เดียว — ไม่ครบจะไม่บันทึกอะไร */
export async function saveAndSendConnection(id: string | null, _prev: ConnectionFormState, fd: FormData) {
  return save(id, "send", fd);
}

export async function reopenConnection(id: string, reason: string): Promise<{ message?: string }> {
  const why = reason.trim();
  if (why.length < 3) return { message: "ระบุเหตุผลที่ถอนกลับ (อย่างน้อย 3 ตัวอักษร)" };
  const actor = await actorFor(`ถอนใบยืนยันการเชื่อมต่อกลับเป็นร่าง: ${why}`);
  if (!actor) return NO_PERMISSION;
  const r = await auditedTransaction(actor, (tx) => reopenConnectionTx(tx, id)).catch((e: unknown) => {
    console.error("reopenConnection failed", id, e);
    return FAILED;
  });
  if ("message" in r && r.message) return { message: r.message };
  refresh();
  return {};
}

export async function deleteConnection(id: string): Promise<{ message?: string }> {
  const actor = await actorFor("ลบใบยืนยันการเชื่อมต่อ (ร่าง)");
  if (!actor) return NO_PERMISSION;
  const r = await auditedTransaction(actor, (tx) => deleteConnectionTx(tx, id)).catch((e: unknown) => {
    console.error("deleteConnection failed", id, e);
    return FAILED;
  });
  if ("message" in r && r.message) return { message: r.message };
  if ("keys" in r) await Promise.all(r.keys.map(removeFile));
  redirect("/connections");
}

// ───────── ไฟล์แนบ (ฟอร์มที่บริษัทกรอกแล้ว — แนบได้หลายไฟล์ เฉพาะใบที่ยังเป็นร่าง) ─────────

export type FileFormState = { ok?: boolean; errors?: Partial<Record<string, string>>; message?: string };

/** ตรวจไฟล์ครบทุกไฟล์ก่อนเก็บ (ไม่ผ่านสักไฟล์ = ไม่แนบเลย) แล้วเก็บลง storage — ผู้เรียกต้องลบไฟล์เองถ้า transaction ล้ม */
async function prepareFiles(fd: FormData): Promise<{ uploads: PendingUpload[] } | { error: string }> {
  const files = fd.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
  const checks = files.map((f) => ({ f, c: validateUpload({ name: f.name, type: f.type, size: f.size }) }));
  const bad = checks.find((x) => !x.c.ok);
  if (bad && !bad.c.ok) return { error: `${bad.f.name}: ${bad.c.message}` };
  const uploads: PendingUpload[] = [];
  try {
    for (const { f, c } of checks) {
      if (!c.ok) continue;
      const key = newFileKey(c.ext);
      await getStorage().put(key, new Uint8Array(await f.arrayBuffer()), f.type);
      uploads.push({ key, fileName: f.name, mimeType: f.type, sizeBytes: f.size });
    }
  } catch (e) {
    console.error("prepareFiles failed", e);
    await Promise.all(uploads.map((u) => removeFile(u.key)));
    return { error: "อัปโหลดไฟล์ไม่สำเร็จ — ลองใหม่อีกครั้ง" };
  }
  return { uploads };
}

export async function attachConnectionFiles(connectionId: string, _prev: FileFormState, fd: FormData): Promise<FileFormState> {
  const actor = await actorFor("แนบไฟล์ใบยืนยันการเชื่อมต่อ");
  if (!actor) return NO_PERMISSION;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const prepared = await prepareFiles(fd);
  if ("error" in prepared) return { errors: { file: prepared.error } };
  if (!prepared.uploads.length) return { errors: { file: "กรุณาเลือกไฟล์" } };
  const { uploads } = prepared;
  const title = uploads.length === 1 ? parsed.data.title : null;
  const r = await auditedTransaction(actor, (tx) => attachConnectionFilesTx(tx, connectionId, uploads, title, actor.actor)).catch((e: unknown) => {
    console.error("attachConnectionFiles failed", connectionId, e);
    return null;
  });
  if (!r || !("ok" in r)) {
    await Promise.all(uploads.map((u) => removeFile(u.key)));
    return r ? { message: r.message } : FAILED;
  }
  refresh();
  return { ok: true };
}

export async function updateConnectionFile(connectionId: string, documentId: string, _prev: FileFormState, fd: FormData): Promise<FileFormState> {
  const actor = await actorFor("แก้คำอธิบายไฟล์แนบของใบยืนยันการเชื่อมต่อ");
  if (!actor) return NO_PERMISSION;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const r = await auditedTransaction(actor, (tx) => updateConnectionFileTx(tx, connectionId, documentId, parsed.data.title)).catch(() => null);
  if (!r) return FAILED;
  if (!("ok" in r)) return { message: r.message };
  refresh();
  return { ok: true };
}

export async function deleteConnectionFile(connectionId: string, documentId: string): Promise<FileFormState> {
  const actor = await actorFor("ลบไฟล์แนบของใบยืนยันการเชื่อมต่อ");
  if (!actor) return NO_PERMISSION;
  const r = await auditedTransaction(actor, (tx) => deleteConnectionFileTx(tx, connectionId, documentId)).catch(() => null);
  if (!r) return FAILED;
  if (!("ok" in r)) return { message: r.message };
  await removeFile(r.fileKey);
  refresh();
  return { ok: true };
}

/** เริ่มใบจากไฟล์ที่บริษัทกรอกมา: สร้างใบร่าง (เขต + บริษัท + วันที่จัดทำวันนี้) พร้อมแนบไฟล์ใน transaction เดียว แล้วไปหน้าใบนั้น — รายการบริการกรอกทีหลังได้ */
export async function startConnectionFromFile(_prev: ConnectionFormState, fd: FormData): Promise<ConnectionFormState> {
  const actor = await actorFor("สร้างใบยืนยันการเชื่อมต่อจากไฟล์ที่บริษัทกรอกมา");
  if (!actor) return NO_PERMISSION;
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());
  const r = parseConnection(
    {
      ...emptyConnection(today),
      regionId: String(fd.get("regionId") ?? ""),
      customerId: String(fd.get("customerId") ?? ""),
      companyName: String(fd.get("companyName") ?? ""),
      provinceName: String(fd.get("provinceName") ?? ""),
      repName: String(fd.get("repName") ?? ""),
      repPhone: String(fd.get("repPhone") ?? ""),
      visitDate: String(fd.get("visitDate") ?? ""),
    },
    "draft",
  );
  const required: Record<string, string> = {};
  if (!String(fd.get("provinceName") ?? "").trim()) required.provinceName = "ระบุจังหวัด";
  if (!String(fd.get("repName") ?? "").trim()) required.repName = "ระบุผู้แทนบริษัท";
  if (!String(fd.get("visitDate") ?? "").trim()) required.visitDate = "ระบุวันที่เข้าพื้นที่";
  if (!r.ok || Object.keys(required).length) {
    return { errors: { ...(r.ok ? {} : r.errors), ...required }, message: "กรอกข้อมูลให้ครบก่อนบันทึก" };
  }
  const prepared = await prepareFiles(fd);
  if ("error" in prepared) return { errors: { file: prepared.error } };
  if (!prepared.uploads.length) return { errors: { file: "กรุณาเลือกไฟล์ที่บริษัทกรอกมา" } };
  const { uploads } = prepared;
  const out = await auditedTransaction(actor, async (tx) => {
    const saved = await saveConnectionTx(tx, null, r.data, { pea: undefined, company: undefined }, actor.actor);
    if ("message" in saved) return saved;
    const attached = await attachConnectionFilesTx(tx, saved.id, uploads, null, actor.actor);
    return "message" in attached ? attached : saved;
  }).catch((e: unknown) => {
    console.error("startConnectionFromFile failed", e);
    return null;
  });
  if (!out || "message" in out) {
    await Promise.all(uploads.map((u) => removeFile(u.key)));
    return out ? { message: out.message } : FAILED;
  }
  redirect(`/connections/${out.id}`);
}
