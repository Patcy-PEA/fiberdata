"use server";

import { refresh } from "next/cache";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import type { TX } from "@/lib/db";
import type { Saved } from "@/lib/fiber/save";
import { parseCoreNumbers } from "@/lib/fiber/validate";
import { canReserve } from "@/lib/reservations/compute";
import { ReservationConflict, bindPortTx, cancelReservationTx, createCoreReservationTx, createPortReservationTx, moveReservedCoreTx, releaseItemTx, updateReservationTx } from "@/lib/reservations/save";
import { parseReservation, type FieldErrors } from "@/lib/reservations/validate";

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
    e instanceof ReservationConflict ? { message: e.message } : logged(what)(e),
  );
  if (result && "ok" in result) refresh();
  return stateOf(result);
}

export async function createCoreReservation(segmentId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const numbers = parseCoreNumbers(text(fd, "cores"));
  if (!numbers) return BAD_CORES;
  const parsed = parseReservation(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  return run(actor, "createCoreReservation", `จอง core ${numbers.join(", ")}`, (tx, actor) => createCoreReservationTx(tx, segmentId, numbers, parsed.data, actor));
}

export async function createPortReservation(deviceId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const numbers = parseCoreNumbers(text(fd, "ports"));
  if (!numbers) return BAD_PORTS;
  const parsed = parseReservation(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  return run(actor, "createPortReservation", `จอง port ${numbers.join(", ")}`, (tx, actor) => createPortReservationTx(tx, deviceId, numbers, parsed.data, actor));
}

export async function updateReservation(id: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const parsed = parseReservation(fd);
  if (!parsed.ok) return { errors: parsed.errors };
  const remove = fd.getAll("remove").map(String).filter(Boolean);
  return run(actor, "updateReservation", remove.length ? `แก้ไขการจอง (ยกเลิกจอง ${remove.length} รายการ)` : "แก้ไขรายละเอียดการจอง", (tx) => updateReservationTx(tx, id, parsed.data, remove));
}

export async function cancelReservation(id: string): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  return run(actor, "cancelReservation", "ยกเลิกการจอง", (tx) => cancelReservationTx(tx, id));
}

export async function releaseReservationItem(reservationId: string, itemId: string): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  return run(actor, "releaseReservationItem", "ยกเลิกจองบางรายการ", (tx) => releaseItemTx(tx, reservationId, itemId));
}

export async function moveReservedCore(segmentId: string, from: number, _prev: FormState, fd: FormData): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  const to = Number(fd.get("to"));
  if (!Number.isInteger(to) || to < 1) return { errors: { to: "เลือก core ปลายทาง" } };
  return run(actor, "moveReservedCore", `ย้ายการจอง core ${from} → ${to}`, (tx) => moveReservedCoreTx(tx, segmentId, from, to));
}

export async function bindReservedPort(routeId: string, deviceId: string, portNo: number, contractId: string): Promise<FormState> {
  const actor = await reserver();
  if (!actor) return READ_ONLY;
  if (!contractId) return { message: "เลือกสัญญาของเส้นทางนี้ก่อนผูก port" };
  return run(actor, "bindReservedPort", `ผูก port ${portNo} ที่จองไว้กับเส้นทาง`, (tx, actor) => bindPortTx(tx, deviceId, portNo, { routeId, contractId }, actor));
}
