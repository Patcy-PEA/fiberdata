/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว)
 * ทุกเคส rollback ตอนท้าย → ไม่ทิ้งข้อมูลไว้ในฐานข้อมูล
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { auditedTransaction, AuditRequiredError } from "./index";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };

/** รัน fn ใน auditedTransaction แล้ว rollback เสมอ คืนค่าที่ fn คืน */
async function inRollback<T>(fn: Parameters<typeof auditedTransaction<T>>[1], actor = kbt): Promise<T> {
  let out: T;
  await expect(
    auditedTransaction(actor, async (tx) => {
      out = await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
  return out!;
}

const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

describe.skipIf(!reachable)("audit extension (DB)", () => {
  afterAll(() => db.$disconnect());

  it("เขียนนอก auditedTransaction ถูกปฏิเสธ", async () => {
    const c = await db.customer.findFirstOrThrow();
    await expect(db.customer.update({ where: { id: c.id }, data: { address: "x" } })).rejects.toBeInstanceOf(AuditRequiredError);
    expect((await db.customer.findUniqueOrThrow({ where: { id: c.id } })).address).toBe(c.address);
  });

  it("update: บันทึก 1 แถวต่อฟิลด์ที่เปลี่ยน + แจ้งเตือน กบข./กดส. ใน transaction เดียวกัน แล้ว rollback พร้อมกัน", async () => {
    const auditBefore = await db.auditLog.count();
    const notiBefore = await db.notification.count();
    const core = await db.coreAssignment.findFirstOrThrow({ where: { status: "FREE", coreNumber: 1 } });

    const seen = await inRollback(async (tx) => {
      await tx.coreAssignment.update({ where: { id: core.id }, data: { status: "FAULTY", statusReason: "integration test" } });
      const logs = await tx.auditLog.findMany({ where: { entityId: core.id } });
      // เฉพาะแจ้งเตือนของ core ที่ทดสอบ — ฐานข้อมูล dev อาจมีแจ้งเตือนจากการใช้งานจริงอยู่แล้ว (ชำรุด → แจ้ง กบข./กดส.)
      const notis = await tx.notification.findMany({
        where: { type: "FAULT", payload: { path: ["coreAssignmentId"], equals: core.id } },
        orderBy: { recipientUnit: "asc" },
      });
      return { logs, notis };
    });

    expect(seen.logs).toHaveLength(2);
    expect(seen.logs.find((l) => l.field === "status")).toMatchObject({ entity: "CoreAssignment", oldValue: "FREE", newValue: "FAULTY", actor: "test-kbt", role: "KBT", reason: "integration test" });
    expect(seen.notis.map((n) => n.recipientUnit)).toEqual(["KBK", "KDS"]);
    // rollback แล้วไม่เหลืออะไร
    expect(await db.auditLog.count()).toBe(auditBefore);
    expect(await db.notification.count()).toBe(notiBefore);
    expect((await db.coreAssignment.findUniqueOrThrow({ where: { id: core.id } })).status).toBe("FREE");
  });

  it("หน่วยงานปิดรับหมวด → ไม่สร้างแจ้งเตือนหมวดนั้นให้หน่วยงานนั้น (หน่วยอื่นยังได้) แล้ว rollback", async () => {
    const core = await db.coreAssignment.findFirstOrThrow({ where: { status: "FREE", coreNumber: 1 } });
    const units = await inRollback(async (tx) => {
      await tx.notificationMute.create({ data: { unit: "KBK", category: "FAULT" } });
      await tx.coreAssignment.update({ where: { id: core.id }, data: { status: "FAULTY", statusReason: "integration test" } });
      const notis = await tx.notification.findMany({ where: { type: "FAULT", payload: { path: ["coreAssignmentId"], equals: core.id } } });
      return notis.map((n) => n.recipientUnit);
    });
    expect(units).toEqual(["KDS"]);
  });

  it("ยกเลิกสัญญา → แจ้ง กปร. + ตั้งให้ส่งอีเมล", async () => {
    const c = await db.contract.findFirstOrThrow({ where: { status: "ACTIVE" } });
    const notis = await inRollback(async (tx) => {
      await tx.contract.update({ where: { id: c.id }, data: { status: "CANCELLED" } });
      // เฉพาะแจ้งเตือนของสัญญาที่ทดสอบ — ฐานข้อมูล dev อาจมีแจ้งเตือน CONTRACT_CANCELLED จากการใช้งานจริงอยู่แล้ว
      return tx.notification.findMany({ where: { type: "CONTRACT_CANCELLED", payload: { path: ["contractId"], equals: c.id } } });
    });
    expect(notis).toHaveLength(1);
    expect(notis[0]).toMatchObject({ recipientUnit: "KPR", sendEmail: true });
  });

  it("create/delete บันทึกทั้งแถว; Decimal เก็บเป็น string", async () => {
    const logs = await inRollback(async (tx) => {
      const r = await tx.rateTable.create({
        data: { serviceType: "SITE", rate: "11000.50", unit: "ตู้/เดือน", effectiveFrom: new Date("2027-01-01") },
      });
      await tx.rateTable.delete({ where: { id: r.id } });
      return tx.auditLog.findMany({ where: { entityId: r.id }, orderBy: { id: "asc" } });
    });
    expect(logs).toHaveLength(2);
    expect(logs[0].oldValue).toBeNull();
    expect((logs[0].newValue as Record<string, unknown>).rate).toBe("11000.5");
    expect(logs[1].newValue).toBeNull();
    expect((logs[1].oldValue as Record<string, unknown>).serviceType).toBe("SITE");
  });

  it("update ที่ไม่มีอะไรเปลี่ยน ไม่บันทึก", async () => {
    const c = await db.customer.findFirstOrThrow();
    // นับเฉพาะแถวที่เกิดใน transaction นี้ — ลูกค้าอาจมีประวัติจริงจากการแก้ไขผ่านหน้าจออยู่แล้ว
    const before = await db.auditLog.count({ where: { entityId: c.id } });
    const after = await inRollback(async (tx) => {
      await tx.customer.update({ where: { id: c.id }, data: { companyName: c.companyName } });
      return tx.auditLog.count({ where: { entityId: c.id } });
    });
    expect(after).toBe(before);
  });
});
