"use server";

import { refresh } from "next/cache";
import { auditedTransaction } from "@/lib/audit";
import type { PendingUpload } from "@/lib/documents/save";
import { removeStoredFile, storeUpload } from "@/lib/documents/form-upload";
import { getCurrentUser } from "@/lib/auth";
import { db, type TX } from "@/lib/db";
import type { Saved } from "@/lib/fiber/save";
import { parseCoreNumbers, parseDocTitle } from "@/lib/fiber/validate";
import { SaveRollback } from "@/lib/bandwidth/save";
import { withRealDevice } from "@/lib/reservations/real-device";
import { canConfirm, canReserve } from "@/lib/reservations/compute";
import {
  ReservationConflict,
  attachReservationFileTx,
  bindPortTx,
  cancelReservationTx,
  confirmReservationTx,
  connectReservationTx,
  createCoreReservationTx,
  createPortReservationTx,
  deleteReservationFileTx,
  moveReservedCoreTx,
  rejectReservationTx,
  releaseItemTx,
  setNoContractTx,
  updateReservationFileTx,
  updateReservationTx,
} from "@/lib/reservations/save";
import { parseCancelUseReason, parseConnectDate, parseDecisionNote, parseNoContractReason, parseOptionalConnectDate, parseReservation, parseUsedSince, type FieldErrors } from "@/lib/reservations/validate";

/** ผลของ action ที่ใช้กับ useActionState */
export type FormState = { ok?: boolean; errors?: FieldErrors; message?: string };

const READ_ONLY: FormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การจองทำได้เฉพาะ กบท. และ กบข./กดส." };
const FAILED: FormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };
const BAD_CORES: FormState = { errors: { cores: "รูปแบบเลข core ไม่ถูกต้อง (เช่น 4, 11 หรือ 16-19)" } };
const BAD_PORTS: FormState = { errors: { ports: "รูปแบบเลข port ไม่ถูกต้อง (เช่น 4, 11 หรือ 16-19)" } };

/** สิทธิ์การจอง (spec §5.1): กบท. และ กบข./กดส. — ผู้บริหารดูอย่างเดียว */
async function reserver() {
  const user = await getCurrentUser();
  if (!canReserve(user.role)) return null;
  return { actor: user.id, role: user.role, unit: user.unit };
}
type Actor = NonNullable<Awaited<ReturnType<typeof reserver>>>;

const CONFIRM_ONLY: FormState = { message: "การยืนยัน/ไม่รับการจองทำได้เฉพาะ กบข./กดส." };
const OWNER_ONLY: FormState = { message: "แก้ไข/ยกเลิกได้เฉพาะผู้ที่บันทึกการจองนี้" };

/** แก้ไข/ยกเลิกการจอง-การใช้งาน: เฉพาะผู้ที่บันทึกใบนั้น (createdBy) — ไม่พบใบ ให้ flow เดิมตอบเอง */
async function ownerGate(actor: Actor, reservationId: string): Promise<FormState | null> {
  const r = await db.reservation.findUnique({ where: { id: reservationId }, select: { createdBy: true } });
  return !r || r.createdBy === actor.actor ? null : OWNER_ONLY;
}

/** ยืนยัน/ไม่รับการจอง: เฉพาะ กบข./กดส. (spec 2026-11-30) */
async function confirmer(): Promise<Actor | null> {
  const user = await getCurrentUser();
  if (!canConfirm(user.role)) return null;
  return { actor: user.id, role: user.role, unit: user.unit };
}

function stateOf(result: Saved | undefined): FormState {
  if (!result) return FAILED;
  if ("errors" in result) return { errors: result.errors };
  if ("message" in result) return { message: result.message };
  return { ok: true };
}

const logged = (what: string) => (e: unknown) => {
  console.error(`${what} failed`, e);
  return undefined;
};

const text = (fd: FormData, name: string) => String(fd.get(name) ?? "");

/** รัน tx ในฐานะผู้จอง — สำเร็จแล้ว refresh หน้า */
async function run(actor: Actor, what: string, reason: string, fn: (tx: TX, actor: string) => Promise<Saved>): Promise<FormState> {
  const result = await auditedTransaction({ ...actor, reason }, (tx) => fn(tx, actor.actor)).catch((e: unknown) =>
    e instanceof ReservationConflict ? { message: e.message } : e instanceof SaveRollback ? e.result : logged(what)(e),
  );
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

/** เก็บไฟล์ที่แนบมากับฟอร์มจอง (ช่อง files หลายไฟล์ ไม่บังคับ) — ผิดข้อกำหนดไฟล์ใดไฟล์หนึ่ง = ไม่เก็บเลย */
async function storeAll(fd: FormData): Promise<{ uploads: PendingUpload[] } | { error: string }> {
  const uploads: PendingUpload[] = [];
  for (const f of fd.getAll("files")) {
    if (f instanceof File && f.size === 0) continue; // ไม่ได้เลือกไฟล์
    const stored = await storeUpload(f);
    if ("error" in stored) {
      await Promise.all(uploads.map((u) => removeStoredFile(u.key)));
      return { error: `${f instanceof File ? f.name : "ไฟล์"}: ${stored.error}` };
    }
    uploads.push(stored.upload);
  }
  return { uploads };
}

/** สร้างใบจอง + แนบไฟล์ใน tx เดียว — ไม่สำเร็จ ลบไฟล์ที่เก็บไว้แล้วทิ้ง */
async function createWithFiles(
  actor: Actor,
  what: string,
  reason: string,
  fd: FormData,
  create: (tx: TX, actor: string) => Promise<Saved<{ id: string }>>,
): Promise<FormState> {
  const stored = await storeAll(fd);
  if ("error" in stored) return { errors: { files: stored.error } };
  const state = await run(actor, what, reason, async (tx, by) => {
    const r = await create(tx, by);
    if (!("ok" in r)) return r;
    for (const u of stored.uploads) {
      const a = await attachReservationFileTx(tx, r.id, u, null, by);
      if (!("ok" in a)) throw new ReservationConflict("message" in a ? a.message : "แนบเอกสารไม่สำเร็จ");
    }
    return { ok: true };
  });
  if (!state.ok) await Promise.all(stored.uploads.map((u) => removeStoredFile(u.key)));
  return state;
}

export async function createCoreReservation(segmentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const numbers = parseCoreNumbers(text(fd, "cores"));
  if (!numbers) return BAD_CORES;
  const parsed = parseReservation(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  return createWithFiles(actor, "createCoreReservation", `จอง core ${numbers.join(", ")}`, fd, (tx, by) => createCoreReservationTx(tx, segmentId, numbers, parsed.data, by));
}

export async function createPortReservation(deviceId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const numbers = parseCoreNumbers(text(fd, "ports"));
  if (!numbers) return BAD_PORTS;
  const parsed = parseReservation(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  return createWithFiles(actor, "createPortReservation", `จอง port ${numbers.join(", ")}`, fd, (tx, by) => withRealDevice(tx, deviceId, text(fd, "routeId"), by, (id) => createPortReservationTx(tx, id, numbers, parsed.data, by)));
}

/** บันทึกว่าหน่วยงานภายนอกใช้ core อยู่แล้ว (ยังไม่มีสัญญา) — หลาย core ได้ (ใบเดียว); ใบยืนยันแล้วทันที กบท. ผูกสัญญาทีหลัง */
export async function createObservedCoreUsage(segmentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const numbers = parseCoreNumbers(text(fd, "cores"));
  if (!numbers) return BAD_CORES;
  const parsed = parseReservation(fd, { observed: true });
  const since = parseUsedSince(fd);
  if (!parsed.ok || !since.ok) return { errors: { ...(parsed.ok ? {} : parsed.errors), ...(since.ok ? {} : since.errors) } };
  return createWithFiles(actor, "createObservedCoreUsage", `บันทึกหน่วยงานภายนอกใช้ core ${numbers.join(", ")} อยู่ ตั้งแต่ ${since.date.toISOString().slice(0, 10)}`, fd, (tx, by) =>
    createCoreReservationTx(tx, segmentId, numbers, parsed.data, by, { observed: true, usedSince: since.date }),
  );
}

/** บันทึกว่าหน่วยงานภายนอกใช้ port อยู่แล้ว (ยังไม่มีสัญญา) — หลาย port ได้ (ใบเดียว) */
export async function createObservedPortUsage(deviceId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const numbers = parseCoreNumbers(text(fd, "ports"));
  if (!numbers) return BAD_PORTS;
  const parsed = parseReservation(fd, { observed: true });
  const since = parseUsedSince(fd);
  if (!parsed.ok || !since.ok) return { errors: { ...(parsed.ok ? {} : parsed.errors), ...(since.ok ? {} : since.errors) } };
  return createWithFiles(actor, "createObservedPortUsage", `บันทึกหน่วยงานภายนอกใช้ port ${numbers.join(", ")} อยู่ ตั้งแต่ ${since.date.toISOString().slice(0, 10)}`, fd, (tx, by) =>
    withRealDevice(tx, deviceId, text(fd, "routeId"), by, (id) => createPortReservationTx(tx, id, numbers, parsed.data, by, { observed: true, usedSince: since.date, routeId: text(fd, "routeId") || undefined })),
  );
}

export async function updateReservation(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const denied = await ownerGate(actor, id);
  if (denied) return denied;
  const parsed = parseReservation(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const remove = fd.getAll("remove").map(String).filter(Boolean);
  return run(actor, "updateReservation", remove.length ? `แก้ไขการจอง (ยกเลิกจอง ${remove.length} รายการ)` : "แก้ไขรายละเอียดการจอง", (tx) => updateReservationTx(tx, id, parsed.data, remove));
}

/** ยกเลิกการจองทั้งใบ — ต้องระบุเหตุผล บันทึกใน audit log */
export async function cancelReservation(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const denied = await ownerGate(actor, id);
  if (denied) return denied;
  const parsed = parseCancelUseReason(fd, "การจอง");
  if (!parsed.ok) return { errors: parsed.errors };
  return run(actor, "cancelReservation", `ยกเลิกการจอง: ${parsed.note}`, (tx) => cancelReservationTx(tx, id));
}

/** ยกเลิกการจอง core/port 1 รายการ — ต้องระบุเหตุผล บันทึกใน audit log แล้วคืนเป็นว่าง */
export async function releaseReservationItem(reservationId: string, itemId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const denied = await ownerGate(actor, reservationId);
  if (denied) return denied;
  const parsed = parseCancelUseReason(fd, "การจอง");
  if (!parsed.ok) return { errors: parsed.errors };
  return run(actor, "releaseReservationItem", `ยกเลิกการจอง: ${parsed.note}`, (tx) => releaseItemTx(tx, reservationId, itemId));
}

/** ยกเลิกการใช้งาน core/port 1 รายการ (ใบที่ยืนยันแล้ว/บันทึกว่าบริษัทใช้อยู่) — ต้องระบุเหตุผล บันทึกใน audit log แล้วคืนเป็นว่าง */
export async function cancelUsageItem(reservationId: string, itemId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const denied = await ownerGate(actor, reservationId);
  if (denied) return denied;
  const parsed = parseCancelUseReason(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  return run(actor, "cancelUsageItem", `ยกเลิกการใช้งาน: ${parsed.note}`, (tx) => releaseItemTx(tx, reservationId, itemId));
}

/** กบข./กดส. ยืนยันการจองทั้งใบ — core/port เป็นสถานะใช้งานจริง */
export async function confirmReservation(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await confirmer();
  if (!actor) return CONFIRM_ONLY;
  const parsed = parseOptionalConnectDate(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const plan = parsed.date;
  return run(actor, "confirmReservation", plan ? `ยืนยันการจอง — แผนเชื่อมต่อใช้งาน ${plan.toISOString().slice(0, 10)}` : "ยืนยันการจอง — ยังไม่ทราบแผนเชื่อมต่อใช้งาน", (tx, by) => confirmReservationTx(tx, id, by, plan));
}

/** กบข./กดส. บันทึกว่าเชื่อมต่อใช้งานแล้ว พร้อมวันที่เชื่อมต่อจริง — รอเชื่อมต่อใช้งาน → ใช้งานอยู่ รอผูกสัญญา */
export async function connectReservation(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await confirmer();
  if (!actor) return CONFIRM_ONLY;
  const parsed = parseConnectDate(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  return run(actor, "connectReservation", `เชื่อมต่อใช้งานแล้ว — วันที่เชื่อมต่อจริง ${parsed.date.toISOString().slice(0, 10)}`, (tx) => connectReservationTx(tx, id, parsed.date));
}

/** กบข./กดส. ยกเลิกการเชื่อมต่อ (ใบที่ยืนยันแล้วรอเชื่อมต่อใช้งาน ยังไม่ได้เชื่อมต่อ) — ต้องมีเหตุผล คืน core/port ทั้งใบเป็นว่าง */
export async function cancelConnection(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await confirmer();
  if (!actor) return CONFIRM_ONLY;
  const parsed = parseCancelUseReason(fd, "การเชื่อมต่อ");
  if (!parsed.ok) return { errors: parsed.errors };
  const r = await db.reservation.findUnique({ where: { id }, select: { status: true, observed: true } });
  if (r && (r.status !== "CONFIRMED" || r.observed)) return { message: "ใบนี้ไม่ได้อยู่ในสถานะรอเชื่อมต่อใช้งานแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง" };
  return run(actor, "cancelConnection", `ยกเลิกการเชื่อมต่อ: ${parsed.note}`, (tx) => cancelReservationTx(tx, id));
}

/** กบข./กดส. ไม่รับการจอง (ต้องมีเหตุผล) — คืน core/port ทั้งใบ */
export async function rejectReservation(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await confirmer();
  if (!actor) return CONFIRM_ONLY;
  const parsed = parseDecisionNote(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  return run(actor, "rejectReservation", "ไม่รับการจอง", (tx) => rejectReservationTx(tx, id, parsed.note));
}

/** บริษัทนี้ไม่ต้องทำสัญญา (ต้องระบุเหตุผล) — กบท./กบข./กดส. ทำได้ */
export async function markNoContract(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const parsed = parseNoContractReason(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  return run(actor, "markNoContract", "ไม่ต้องทำสัญญา", (tx) => setNoContractTx(tx, id, true, parsed.note));
}

/** ยกเลิกการยกเว้น — กลับไปรอผูกสัญญา */
export async function unmarkNoContract(id: string): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  return run(actor, "unmarkNoContract", "ยกเลิกการยกเว้นสัญญา", (tx) => setNoContractTx(tx, id, false, ""));
}

export async function moveReservedCore(segmentId: string, from: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const to = Number(fd.get("to"));
  if (!Number.isInteger(to) || to < 1) return { errors: { to: "เลือก core ปลายทาง" } };
  return run(actor, "moveReservedCore", `ย้ายการจอง core ${from} → ${to}`, (tx) => moveReservedCoreTx(tx, segmentId, from, to));
}

/** แนบเอกสารกับใบจอง (กบท. + กบข./กดส.) */
export async function attachReservationFile(reservationId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const stored = await storeUpload(fd.get("file"));
  if ("error" in stored) return { errors: { file: stored.error } };
  const state = await run(actor, "attachReservationFile", "แนบเอกสารการจอง", (tx, by) => attachReservationFileTx(tx, reservationId, stored.upload, parsed.data.title, by));
  if (!state.ok) await removeStoredFile(stored.upload.key);
  return state;
}

export async function updateReservationFile(reservationId: string, documentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const parsed = parseDocTitle(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  return run(actor, "updateReservationFile", "แก้คำอธิบายเอกสารการจอง", (tx) => updateReservationFileTx(tx, reservationId, documentId, parsed.data.title));
}

export async function deleteReservationFile(reservationId: string, documentId: string): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  let fileKey: string | undefined;
  const state = await run(actor, "deleteReservationFile", "ลบเอกสารการจอง", async (tx) => {
    const r = await deleteReservationFileTx(tx, reservationId, documentId);
    if ("ok" in r) fileKey = r.fileKey;
    return r;
  });
  if (state.ok && fileKey) await removeStoredFile(fileKey);
  return state;
}

export async function bindReservedPort(routeId: string, deviceId: string, portNo: number, contractId: string): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  if (!contractId) return { message: "เลือกสัญญาของเส้นทางนี้ก่อนผูก port" };
  return run(actor, "bindReservedPort", `ผูก port ${portNo} ที่จองไว้กับเส้นทาง`, (tx, actor) => bindPortTx(tx, deviceId, portNo, { routeId, contractId }, actor));
}
