/**
 * Integration test กับฐานข้อมูลจริง — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 * บันทึกเดือนเริ่มเรียกเก็บ/ชำระไว้ถึงเดือน ต้องเขียน audit log ทุกช่องที่เปลี่ยน
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db } from "@/lib/db";
import { setBillingMonthsTx } from "./save";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

describe.skipIf(!reachable)("เดือนเริ่มเรียกเก็บของตารางคำนวณ (DB)", () => {
  afterAll(() => db.$disconnect());

  it("บันทึกแล้วอ่านกลับเป็นวันที่ 1 ของเดือน และมี audit log ของทั้งสองช่อง", async () => {
    const q = await db.quotation.findFirstOrThrow({ select: { id: true } });
    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const out = await setBillingMonthsTx(tx, q.id, { billingStart: "2027-01", paidThrough: "2026-12" });
        const row = await tx.quotation.findUniqueOrThrow({ where: { id: q.id }, select: { billingStartMonth: true, paidThroughMonth: true } });
        const logs = await tx.auditLog.findMany({ where: { entity: "Quotation", entityId: q.id, field: { in: ["billingStartMonth", "paidThroughMonth"] } } });
        seen = { out, row, fields: logs.map((l) => l.field).sort() };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(seen.out).toEqual({ ok: true });
    expect(seen.row).toEqual({ billingStartMonth: new Date("2027-01-01T00:00:00Z"), paidThroughMonth: new Date("2026-12-01T00:00:00Z") });
    expect(seen.fields).toEqual(["billingStartMonth", "paidThroughMonth"]);
  });

  it("ส่ง null = ล้างค่า; รูปแบบเดือนผิดหรือไม่พบใบเสนอ → ข้อความ ไม่เขียนอะไร", async () => {
    const q = await db.quotation.findFirstOrThrow({ select: { id: true } });
    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        await setBillingMonthsTx(tx, q.id, { billingStart: "2027-01", paidThrough: null });
        const cleared = await setBillingMonthsTx(tx, q.id, { billingStart: null, paidThrough: null });
        seen = {
          cleared,
          row: await tx.quotation.findUniqueOrThrow({ where: { id: q.id }, select: { billingStartMonth: true } }),
          bad: await setBillingMonthsTx(tx, q.id, { billingStart: "2027-13", paidThrough: null }),
          badText: await setBillingMonthsTx(tx, q.id, { billingStart: "ม.ค. 2570", paidThrough: null }),
          missing: await setBillingMonthsTx(tx, "ไม่มีใบนี้", { billingStart: "2027-01", paidThrough: null }),
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(seen.cleared).toEqual({ ok: true });
    expect(seen.row).toEqual({ billingStartMonth: null });
    expect(seen.bad).toMatchObject({ message: expect.stringContaining("เดือน") });
    expect(seen.badText).toMatchObject({ message: expect.stringContaining("เดือน") });
    expect(seen.missing).toMatchObject({ message: expect.stringContaining("ไม่พบ") });
  });
});
