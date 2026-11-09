import { AsyncLocalStorage } from "node:async_hooks";
import type { OrgUnit, UserRole } from "@/generated/prisma/enums";

export type AuditActor = {
  /** ชื่อ/รหัสผู้ใช้ที่ทำรายการ */
  actor: string;
  role: UserRole;
  unit?: OrgUnit;
  /** เหตุผลการแก้ไข (ถ้ามี) — บันทึกลง AuditLog.reason */
  reason?: string;
};

export type ChangeOp = "create" | "update" | "delete";

/** การเปลี่ยนแปลง 1 แถว — ใช้ทั้งเขียน AuditLog และสร้างแจ้งเตือน */
export type ChangeEvent = {
  model: string;
  op: ChangeOp;
  id: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
};

export type AuditStore = AuditActor & {
  /** transaction client ที่ใช้เขียน AuditLog/Notification ใน transaction เดียวกับการแก้ไข */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  tx: any;
  /** วันที่อ้างอิงสำหรับกฎแจ้งเตือน (ทดสอบได้) */
  now: Date;
};

export const auditStorage = new AsyncLocalStorage<AuditStore>();

export const currentAudit = () => auditStorage.getStore();
