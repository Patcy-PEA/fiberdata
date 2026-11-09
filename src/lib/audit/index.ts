import { db, type TX } from "@/lib/db";
import { auditStorage, type AuditActor } from "./context";

export { AuditRequiredError } from "./extension";
export type { AuditActor, ChangeEvent } from "./context";

/**
 * เปิด transaction ที่บันทึก audit log + แจ้งเตือนอัตโนมัติ
 *
 *   await auditedTransaction({ actor: user.id, role: user.role, reason }, async (tx) => {
 *     await tx.contract.update({ where: { id }, data: { status: "CANCELLED" } });
 *   });
 *
 * ถ้า callback throw ทั้งการแก้ไข, AuditLog และ Notification จะถูก rollback พร้อมกัน
 */
export function auditedTransaction<T>(actor: AuditActor, fn: (tx: TX) => Promise<T>, opts: { now?: Date } = {}): Promise<T> {
  return db.$transaction((tx) => auditStorage.run({ ...actor, tx, now: opts.now ?? new Date() }, () => fn(tx)), {
    timeout: 20_000,
  });
}
