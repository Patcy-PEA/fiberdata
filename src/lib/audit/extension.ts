/**
 * Prisma extension: ทุกการเขียนข้อมูลของ model ที่ audit ต้องเกิดใน auditedTransaction()
 * แล้วระบบจะเขียน AuditLog (append-only) + Notification ตามกฎ ใน transaction เดียวกันให้อัตโนมัติ
 *
 * - เขียนนอก auditedTransaction → throw AuditRequiredError (กันลืมบันทึกประวัติ)
 * - update/delete อ่านค่าเดิมก่อน แล้วบันทึก 1 แถวต่อ 1 ฟิลด์ที่เปลี่ยน
 * - create บันทึกทั้งแถวเป็น newValue, delete บันทึกทั้งแถวเป็น oldValue
 * ข้อควรระวัง: ใน callback ต้องใช้ `tx` ที่ได้รับ ไม่ใช่ `db` — ไม่เช่นนั้นการแก้ไขจะอยู่นอก transaction
 */
import { Prisma } from "@/generated/prisma/client";
import { loadMuted } from "@/lib/notifications/load-muted";
import { dropMuted } from "@/lib/notifications/mute";
import { ROLE_UNIT } from "@/lib/dashboard/format";
import { notificationsForChange } from "@/lib/notifications/rules";
import { currentAudit, type AuditStore, type ChangeEvent, type ChangeOp } from "./context";
import { diffRows, snapshot } from "./diff";

/** model ที่ไม่ audit: ตัว log เอง และสถานะอ่านแล้วของแจ้งเตือน (ไม่ใช่ข้อมูลธุรกิจ) */
const NOT_AUDITED = new Set(["AuditLog", "Notification"]);
const WRITE_OPS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
  "delete",
  "deleteMany",
]);

export class AuditRequiredError extends Error {
  constructor(model: string, operation: string) {
    super(`${model}.${operation}: การแก้ไขข้อมูลต้องทำผ่าน auditedTransaction() เพื่อบันทึก audit log`);
    this.name = "AuditRequiredError";
  }
}

const lowerFirst = (s: string) => s[0].toLowerCase() + s.slice(1);
type Row = Record<string, unknown>;

async function record(store: AuditStore, e: ChangeEvent) {
  const before = snapshot(e.before);
  const after = snapshot(e.after);
  const base = { actor: store.actor, role: store.role, entity: e.model, entityId: e.id, reason: store.reason ?? null };

  const rows =
    e.op === "update"
      ? diffRows(before, after).map((d) => ({
          ...base,
          field: d.field,
          oldValue: d.oldValue === null ? Prisma.DbNull : d.oldValue,
          newValue: d.newValue === null ? Prisma.DbNull : d.newValue,
        }))
      : [
          {
            ...base,
            field: null,
            oldValue: e.op === "delete" && before ? before : Prisma.DbNull,
            newValue: e.op === "create" && after ? after : Prisma.DbNull,
          },
        ];
  if (rows.length === 0) return; // update ที่ไม่มีอะไรเปลี่ยน
  await store.tx.auditLog.createMany({ data: rows });

  const raw = notificationsForChange(e, store, store.now);
  const drafts = raw.length ? dropMuted(raw, await loadMuted(store.tx)) : raw; // เคารพหมวดที่หน่วยงานปิดรับ
  if (drafts.length) {
    await store.tx.notification.createMany({
      // ผู้ทำรายการ (ชื่อ + หน่วยงาน) ติดไปกับแจ้งเตือนด้วย เพื่อแสดงว่าใครเปลี่ยน
      data: drafts.map((d) => ({
        recipientUnit: d.recipientUnit,
        type: d.type,
        payload: { ...d.payload, actor: `${store.actor} (${ROLE_UNIT[store.role] ?? store.role})` },
        sendEmail: d.sendEmail,
        dedupeKey: d.dedupeKey,
      })),
      skipDuplicates: true,
    });
  }
}

export const auditExtension = Prisma.defineExtension({
  name: "audit",
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        if (!model || NOT_AUDITED.has(model) || !WRITE_OPS.has(operation)) return query(args);

        const store = currentAudit();
        if (!store) throw new AuditRequiredError(model, operation);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const delegate = store.tx[lowerFirst(model)] as any;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const a = args as any;
        const emit = (op: ChangeOp, id: string, before: Row | null, after: Row | null) =>
          record(store, { model, op, id, before, after });

        switch (operation) {
          case "create": {
            const result = (await query(args)) as Row;
            const after = await delegate.findUnique({ where: { id: result.id } });
            await emit("create", String(result.id), null, after);
            return result;
          }
          case "update":
          case "upsert": {
            const before = (await delegate.findUnique({ where: a.where })) as Row | null;
            const result = (await query(args)) as Row;
            const id = String(result.id ?? before?.id);
            const after = await delegate.findUnique({ where: { id } });
            await emit(before ? "update" : "create", id, before, after);
            return result;
          }
          case "delete": {
            const before = (await delegate.findUnique({ where: a.where })) as Row | null;
            const result = await query(args);
            if (before) await emit("delete", String(before.id), before, null);
            return result;
          }
          case "updateMany":
          case "updateManyAndReturn": {
            const befores = (await delegate.findMany({ where: a.where })) as Row[];
            const result = await query(args);
            const afters = (await delegate.findMany({ where: { id: { in: befores.map((b) => b.id) } } })) as Row[];
            const byId = new Map(afters.map((r) => [r.id, r]));
            for (const b of befores) await emit("update", String(b.id), b, byId.get(b.id) ?? null);
            return result;
          }
          case "deleteMany": {
            const befores = (await delegate.findMany({ where: a.where })) as Row[];
            const result = await query(args);
            for (const b of befores) await emit("delete", String(b.id), b, null);
            return result;
          }
          case "createManyAndReturn": {
            const rows = (await query(args)) as Row[];
            for (const r of rows) await emit("create", String(r.id), null, r);
            return rows;
          }
          case "createMany": {
            const result = await query(args);
            const items = (Array.isArray(a.data) ? a.data : [a.data]) as Row[];
            for (const it of items) await emit("create", String(it.id ?? "(bulk)"), null, it);
            return result;
          }
          default:
            return query(args);
        }
      },
    },
  },
});
