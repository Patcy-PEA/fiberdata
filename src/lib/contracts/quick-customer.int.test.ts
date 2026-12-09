/**
 * Integration test กับฐานข้อมูลจริง — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { quickCreateCustomerTx } from "./quick-customer";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };

const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

/** รันใน transaction แล้ว rollback เสมอ — คืนค่าที่ callback ส่งออกมา */
async function inRollback<T>(fn: (tx: TX) => Promise<T>): Promise<T> {
  let out: T | undefined;
  await expect(
    auditedTransaction(kbt, async (tx) => {
      out = await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
  return out as T;
}

describe.skipIf(!reachable)("เพิ่มบริษัทจากฟอร์มสัญญา (DB)", () => {
  afterAll(() => db.$disconnect());

  it("สร้างบริษัทได้ → id มีอยู่ใน transaction แล้ว rollback", async () => {
    const before = await db.customer.count();
    const seen = await inRollback(async (tx) => {
      const r = await quickCreateCustomerTx(tx, { companyName: "บริษัท ตัวอย่างทดสอบ จำกัด", taxId: "0-1055-99999-99-9", customerGroup: "OPERATOR" });
      if (!("customer" in r)) throw new Error(JSON.stringify(r));
      const row = await tx.customer.findUnique({ where: { id: r.customer.id } });
      return { r, row };
    });
    expect(seen.r).toMatchObject({ customer: { companyName: "บริษัท ตัวอย่างทดสอบ จำกัด" } });
    expect(seen.row).toMatchObject({ taxId: "0105599999999", customerGroup: "OPERATOR" });
    expect(await db.customer.count()).toBe(before);
  });

  it("เลขผู้เสียภาษีซ้ำกับของเดิม → errors.taxId และไม่สร้างแถว", async () => {
    const existing = await db.customer.findFirst({ where: { taxId: { not: null } }, select: { taxId: true } });
    if (!existing?.taxId) throw new Error("seed has no customer with taxId");
    const seen = await inRollback(async (tx) => {
      const n0 = await tx.customer.count();
      const r = await quickCreateCustomer(tx, existing.taxId!);
      return { r, added: (await tx.customer.count()) - n0 };
    });
    expect(seen.r).toEqual({ errors: { taxId: "เลขประจำตัวผู้เสียภาษีนี้มีในระบบแล้ว" } });
    expect(seen.added).toBe(0);
  });

  it("ที่อยู่/เขต/จังหวัด ถูกบันทึกด้วย; เขตหรือจังหวัดที่ไม่มีจริง → error และไม่สร้างแถว", async () => {
    const province = await db.province.findFirstOrThrow({ select: { id: true, defaultRegionId: true } });
    const base = { companyName: "บริษัท ตัวอย่างทดสอบ ที่อยู่ จำกัด", taxId: "", customerGroup: "" };
    const seen = await inRollback(async (tx) => {
      const n0 = await tx.customer.count();
      const bad = await quickCreateCustomerTx(tx, { ...base, regionIds: ["ไม่มีเขตนี้"], provinceIds: ["ไม่มีจังหวัดนี้"] });
      const addedAfterBad = (await tx.customer.count()) - n0;
      const ok = await quickCreateCustomerTx(tx, { ...base, address: " 1 ถนนตัวอย่าง \n เขตตัวอย่าง ", regionIds: [province.defaultRegionId], provinceIds: [province.id] });
      if (!("customer" in ok)) throw new Error(JSON.stringify(ok));
      const row = await tx.customer.findUnique({ where: { id: ok.customer.id }, select: { address: true, regions: { select: { id: true } }, provinces: { select: { id: true } } } });
      return { bad, addedAfterBad, row };
    });
    expect(seen.bad).toEqual({ errors: { regionIds: "เขตไม่ถูกต้อง", provinceIds: "จังหวัดไม่ถูกต้อง" } });
    expect(seen.addedAfterBad).toBe(0);
    expect(seen.row).toEqual({ address: "1 ถนนตัวอย่าง \n เขตตัวอย่าง", regions: [{ id: province.defaultRegionId }], provinces: [{ id: province.id }] });
  });

  it("ชื่อว่าง → errors.companyName", async () => {
    const r = await inRollback((tx) => quickCreateCustomerTx(tx, { companyName: "  ", taxId: "", customerGroup: "" }));
    expect(r).toMatchObject({ errors: { companyName: expect.any(String) } });
  });
});

const quickCreateCustomer = (tx: TX, taxId: string) =>
  quickCreateCustomerTx(tx, { companyName: "บริษัท ซ้ำทดสอบ จำกัด", taxId, customerGroup: "" });
