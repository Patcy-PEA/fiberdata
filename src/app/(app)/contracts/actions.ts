"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { DocumentKind } from "@/generated/prisma/enums";
import { createContractTx, deleteRevisionTx, editRevisionTx, reviseContractTx, updateContractHeaderTx, type RevisionAttachment } from "@/lib/contracts/save";
import { cancelContractTx, reactivateContractTx } from "@/lib/contracts/cancel";
import { deleteContractsTx } from "@/lib/contracts/delete";
import { getStorage } from "@/lib/files/storage";
import { parseDmyBE, parseGuaranteeRow, parseHeader, parseRevision, type AttachmentDraft, type ContractHeaderDraft, type FieldErrors, type GuaranteeDraft, type RevisionDraft } from "@/lib/contracts/validate";


/** ผลของ action ที่ใช้กับ useActionState — ฟอร์มเก็บค่าใน state ของตัวเอง จึงไม่ต้องคืนค่าที่กรอก */
export type ContractFormState = { errors?: FieldErrors; message?: string };

const NO_PERMISSION: ContractFormState = { message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การสร้าง/แก้ไขสัญญาทำได้เฉพาะ กบท." };
const FAILED: ContractFormState = { message: "บันทึกไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };

const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date());

/** REQUIREMENTS §2: สร้าง/แก้ไขสัญญาและการแก้ไขเพิ่มเติม เฉพาะ กบท. */
async function kbtActor(reason?: string) {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return null;
  return { actor: user.id, role: user.role, unit: user.unit, reason };
}

function payload<T>(fd: FormData): T | null {
  try {
    return JSON.parse(String(fd.get("payload") ?? "")) as T;
  } catch {
    return null;
  }
}

/**
 * ไฟล์แนบจากฟอร์ม → ข้อมูลเอกสาร (ยังไม่ตรวจว่าไฟล์มีจริง — save.ts ตรวจใน transaction)
 * ไม่มีไฟล์ → null; ข้อมูลผิดรูป → ข้อความ error ของไฟล์นั้น
 */
function parseAttachment(a: AttachmentDraft | null | undefined): { ok: true; data: RevisionAttachment | null } | { ok: false; error: string } {
  if (!a) return { ok: true, data: null };
  if (typeof a.key !== "string" || !a.key) return { ok: false, error: "ไม่พบไฟล์ที่อัปโหลด กรุณาอัปโหลดใหม่" };
  if (!(Object.values(DocumentKind) as string[]).includes(a.kind)) return { ok: false, error: "ประเภทเอกสารไม่ถูกต้อง" };
  const annexNo = a.kind === "ANNEX" ? Number(a.annexNo) : null;
  if (a.kind === "ANNEX" && !(Number.isInteger(annexNo) && annexNo! >= 1 && annexNo! <= 8)) return { ok: false, error: "กรุณาระบุเลขที่ภาคผนวก 1–8" };
  // title = ชื่อประเภทที่ระบุเอง ใช้กับ "อื่น ๆ" เท่านั้น
  const title =
    a.kind === "OTHER"
      ? String(a.title ?? "")
          .trim()
          .slice(0, 200) || null
      : null;
  const fileName =
    String(a.fileName ?? "")
      .trim()
      .slice(0, 255) || "ไฟล์แนบ";
  return { ok: true, data: { key: a.key, fileName, mimeType: String(a.mimeType ?? ""), sizeBytes: Number(a.sizeBytes) || 0, kind: a.kind, annexNo, title, guaranteeIndex: (a as AttachmentDraft & { guaranteeIndex?: number }).guaranteeIndex ?? null } };
}

const MAX_ATTACHMENTS = 20;

/** ไฟล์แนบหลายไฟล์ — error ราย path "attachments.i" (ฟอร์มแสดงที่ไฟล์นั้น) */
/** ไฟล์ของหลักประกันทุกแถว → ไฟล์แนบของฉบับ (guaranteeIndex = ลำดับแถว) */
function guaranteeFiles(list: GuaranteeDraft[] | undefined): AttachmentDraft[] {
  // ลำดับนับเฉพาะแถวที่บันทึกจริง (แถวกรอกไม่ครบถูกข้าม) — ไฟล์ของแถวที่ถูกข้ามยังแนบกับฉบับ แต่ไม่ผูกกับหลักประกันใด
  let kept = 0;
  return (list ?? []).flatMap((g) => {
    const index = parseGuaranteeRow(g) ? kept++ : null;
    return (g.files ?? []).map((f) => ({ ...f, kind: "GUARANTEE" as const, annexNo: "", title: "", guaranteeIndex: index }) as AttachmentDraft);
  });
}

function parseAttachments(list: unknown): { data: RevisionAttachment[]; errors: FieldErrors } {
  const items = Array.isArray(list) ? (list as AttachmentDraft[]) : [];
  if (items.length > MAX_ATTACHMENTS) return { data: [], errors: { attachments: `แนบได้ไม่เกิน ${MAX_ATTACHMENTS} ไฟล์ต่อครั้ง` } };
  const data: RevisionAttachment[] = [];
  const errors: FieldErrors = {};
  items.forEach((a, i) => {
    const r = parseAttachment(a);
    if (!r.ok) errors[`attachments.${i}`] = r.error;
    else if (r.data) data.push(r.data);
  });
  return { data, errors };
}

export async function createContract(_prev: ContractFormState, fd: FormData): Promise<ContractFormState> {
  const actor = await kbtActor("สร้างสัญญาใหม่");
  if (!actor) return NO_PERMISSION;
  const p = payload<{ header: ContractHeaderDraft; revision: RevisionDraft; attachments?: AttachmentDraft[]; quotationId?: string }>(fd);
  if (!p) return FAILED;
  const h = parseHeader(p.header);
  const r = parseRevision({ ...p.revision, revisionType: "ORIGINAL" });
  const a = parseAttachments([...(p.attachments ?? []), ...guaranteeFiles(p.revision.guarantees)]);
  if (!h.ok || !r.ok || Object.keys(a.errors).length) return { errors: { ...(h.ok ? {} : h.errors), ...(r.ok ? {} : r.errors), ...a.errors } };

  const out = await auditedTransaction(actor, async (tx) => {
    const res = await createContractTx(tx, h.data, r.data, todayIso(), a.data);
    // สร้างจากใบเสนอ → ผูกใบเสนอกับสัญญา (ใบที่ผูกสัญญาแล้วไม่ถูกเปลี่ยน)
    if ("id" in res && typeof p.quotationId === "string" && p.quotationId)
      await tx.quotation.updateMany({ where: { id: p.quotationId, contractId: null }, data: { contractId: res.id } });
    return res;
  }).catch((e: unknown) => {
    console.error("createContract failed", e);
    return null;
  });
  if (!out) return FAILED;
  if ("errors" in out) return { errors: out.errors };
  if ("message" in out) return { message: out.message };
  redirect(`/contracts/${out.id}`);
}

/**
 * แก้ไขข้อมูลที่กรอกผิดของฉบับล่าสุด (ไม่สร้างฉบับใหม่) — ต้องระบุเหตุผล บันทึกใน audit log
 * ต้นฉบับ (ครั้งที่ 0) ส่ง header มาด้วย; ฉบับเปลี่ยนแปลงไม่มี header
 */
export async function editRevision(contractId: string, revisionNo: number, _prev: ContractFormState, fd: FormData): Promise<ContractFormState> {
  const p = payload<{ header?: ContractHeaderDraft; revision: RevisionDraft; attachments?: AttachmentDraft[]; reason?: string }>(fd);
  if (!p) return FAILED;
  const reason = String(p.reason ?? "").trim();
  const actor = await kbtActor(`แก้ไขข้อมูลที่กรอกผิด (${revisionNo === 0 ? "ต้นฉบับ" : `ครั้งที่ ${revisionNo}`}): ${reason}`);
  if (!actor) return NO_PERMISSION;
  const errors: FieldErrors = {};
  if (!reason) errors.editReason = "ระบุเหตุผลที่แก้ไข เช่น กรอกอัตราผิด";
  else if (reason.length > 500) errors.editReason = "เหตุผลยาวเกิน 500 ตัวอักษร";
  if (revisionNo > 0 && p.revision.revisionType === "ORIGINAL") errors.revisionType = "เลือกประเภทเอกสารการเปลี่ยนแปลง";
  const h = revisionNo === 0 && p.header ? parseHeader(p.header) : null;
  const r = parseRevision(revisionNo === 0 ? { ...p.revision, revisionType: "ORIGINAL" } : p.revision);
  const a = parseAttachments([...(p.attachments ?? []), ...guaranteeFiles(p.revision.guarantees)]);
  if ((h && !h.ok) || !r.ok || Object.keys(a.errors).length || Object.keys(errors).length) return { errors: { ...errors, ...(h && !h.ok ? h.errors : {}), ...(r.ok ? {} : r.errors), ...a.errors } };

  const out = await auditedTransaction(actor, (tx) => editRevisionTx(tx, contractId, revisionNo, h?.ok ? h.data : null, r.data, todayIso(), a.data)).catch((e: unknown) => {
    console.error("editRevision failed", contractId, revisionNo, e);
    return null;
  });
  if (!out) return FAILED;
  if ("errors" in out) return { errors: out.errors };
  if ("message" in out) return { message: out.message };
  redirect(`/contracts/${contractId}?rev=${revisionNo}`);
}

export async function reviseContract(contractId: string, _prev: ContractFormState, fd: FormData): Promise<ContractFormState> {
  const p = payload<{ revision: RevisionDraft; attachments?: AttachmentDraft[] }>(fd);
  if (!p) return FAILED;
  if (p.revision.revisionType === "ORIGINAL") return { errors: { revisionType: "เลือกประเภทการแก้ไข" } };
  const actor = await kbtActor(p.revision.note.trim() || "แก้ไขสัญญา");
  if (!actor) return NO_PERMISSION;
  const r = parseRevision(p.revision);
  const a = parseAttachments([...(p.attachments ?? []), ...guaranteeFiles(p.revision.guarantees)]);
  if (!r.ok || Object.keys(a.errors).length) return { errors: { ...(r.ok ? {} : r.errors), ...a.errors } };

  const out = await auditedTransaction(actor, (tx) => reviseContractTx(tx, contractId, r.data, todayIso(), a.data)).catch((e: unknown) => {
    console.error("reviseContract failed", contractId, e);
    return null;
  });
  if (!out) return FAILED;
  if ("errors" in out) return { errors: out.errors };
  if ("message" in out) return { message: out.message };
  redirect(`/contracts/${contractId}${out.revisionNo != null ? `?rev=${out.revisionNo}` : ""}`);
}

/** ลบเอกสารการเปลี่ยนแปลงฉบับล่าสุดที่บันทึกผิด — ฉบับก่อนหน้ากลับมามีผล, ไฟล์ของฉบับนี้ถูกลบด้วย */
export async function deleteRevision(contractId: string, revisionNo: number): Promise<ContractFormState> {
  const actor = await kbtActor(`ลบเอกสารการเปลี่ยนแปลงครั้งที่ ${revisionNo} (บันทึกผิด)`);
  if (!actor) return NO_PERMISSION;
  const out = await auditedTransaction(actor, (tx) => deleteRevisionTx(tx, contractId, revisionNo, todayIso())).catch((e: unknown) => {
    console.error("deleteRevision failed", contractId, revisionNo, e);
    return null;
  });
  if (!out) return FAILED;
  if ("message" in out) return { message: out.message };
  // แถวถูกลบแล้ว — ลบไฟล์ไม่สำเร็จไม่ทำให้ action ล้ม (ไฟล์ค้างเก็บกวาดภายหลังได้)
  for (const key of out.fileKeys)
    await getStorage()
      .delete(key)
      .catch((e: unknown) => console.error("deleteRevision: ลบไฟล์ไม่สำเร็จ", key, e));
  redirect(`/contracts/${contractId}?rev=${out.previousNo}`);
}

/** ผลของแผงแก้ไขหัวสัญญา */
export type HeaderFormState = { ok?: boolean; errors?: FieldErrors; message?: string };

/** แก้ข้อมูลหัวสัญญา (ทุกสัญญา) — ไม่แตะฉบับและรายการบริการ, ไม่ต้องระบุเหตุผล (ประวัติเก็บค่าเดิม/ใหม่) */
export async function updateContractHeader(contractId: string, _prev: HeaderFormState, fd: FormData): Promise<HeaderFormState> {
  const actor = await kbtActor("แก้ไขข้อมูลหัวสัญญา");
  if (!actor) return NO_PERMISSION;
  const str = (k: string) => String(fd.get(k) ?? "");
  const h = parseHeader({
    contractNo: str("contractNo"),
    customerId: str("customerId"),
    guaranteeType: str("guaranteeType") as ContractHeaderDraft["guaranteeType"],
    regionIds: fd.getAll("regionIds").filter((x): x is string => typeof x === "string"),
    autoRenewYears: str("autoRenewYears"),
    paymentDays: str("paymentDays"),
    note: str("note"),
  });
  if (!h.ok) return { errors: h.errors };
  const out = await auditedTransaction(actor, (tx) => updateContractHeaderTx(tx, contractId, h.data)).catch((e: unknown) => {
    console.error("updateContractHeader failed", contractId, e);
    return null;
  });
  if (!out) return FAILED;
  if ("errors" in out) return { errors: out.errors };
  if ("message" in out) return { message: out.message };
  refresh();
  return { ok: true };
}

/** ลบสัญญาที่บันทึกผิดทั้งฉบับ (ทุกฉบับ/รายการ/ไฟล์) — core ที่มีเลขคืนเป็นว่าง, ประวัติการลบบันทึกไว้ */
export async function deleteContract(contractId: string): Promise<ContractFormState> {
  const actor = await kbtActor("ลบสัญญาที่บันทึกผิด");
  if (!actor) return NO_PERMISSION;
  const out = await auditedTransaction(actor, async (tx) => {
    if (!(await tx.contract.findUnique({ where: { id: contractId }, select: { id: true } }))) return null;
    return deleteContractsTx(tx, [contractId]);
  }).catch((e: unknown) => {
    console.error("deleteContract failed", contractId, e);
    return undefined;
  });
  if (out === undefined) return { message: "ลบไม่สำเร็จ ข้อมูลยังไม่ถูกเปลี่ยน — ลองใหม่อีกครั้ง" };
  if (out === null) return { message: "ไม่พบสัญญานี้ อาจถูกลบไปแล้ว" };
  for (const key of out.fileKeys)
    await getStorage()
      .delete(key)
      .catch((e: unknown) => console.error("deleteContract: ลบไฟล์ไม่สำเร็จ", key, e));
  redirect("/contracts");
}

/**
 * ยกเลิกสัญญา (มีหนังสือแจ้งยกเลิก) — มีผลตั้งแต่วันที่กรอก: ค่าบริการถึงวันก่อนหน้า, core ว่างตั้งแต่วันนั้น
 * ข้อมูลและประวัติอยู่ครบ (ต่างจากลบสัญญา)
 */
export async function cancelContract(contractId: string, _prev: HeaderFormState, fd: FormData): Promise<HeaderFormState> {
  const ref =
    String(fd.get("cancelRef") ?? "")
      .trim()
      .slice(0, 200) || null;
  const raw = String(fd.get("cancelledFrom") ?? "").trim();
  const actor = await kbtActor(`ยกเลิกสัญญา ตั้งแต่ ${raw}${ref ? ` (${ref})` : ""}`);
  if (!actor) return NO_PERMISSION;
  const from = raw ? parseDmyBE(raw) : null;
  if (!from) return { errors: { cancelledFrom: raw ? "วันที่ไม่ถูกต้อง (วว/ดด/ปปปป พ.ศ.)" : "ระบุวันที่ยกเลิกมีผล" } };
  const out = await auditedTransaction(actor, (tx) => cancelContractTx(tx, contractId, from, ref, todayIso())).catch((e: unknown) => {
    console.error("cancelContract failed", contractId, e);
    return null;
  });
  if (!out) return FAILED;
  if ("message" in out) return { message: out.message };
  refresh();
  return { ok: true };
}

/** กลับมาใช้งาน (กรณีกดยกเลิกผิด) */
export async function reactivateContract(contractId: string): Promise<HeaderFormState> {
  const actor = await kbtActor("ยกเลิกการยกเลิกสัญญา (กลับมาใช้งาน)");
  if (!actor) return NO_PERMISSION;
  const out = await auditedTransaction(actor, (tx) => reactivateContractTx(tx, contractId, todayIso())).catch((e: unknown) => {
    console.error("reactivateContract failed", contractId, e);
    return null;
  });
  if (!out) return FAILED;
  if ("message" in out) return { message: out.message };
  refresh();
  return { ok: true };
}
