/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { addLossTx, assignLineCoresTx, createSegmentTx, deleteLossTx, deleteSegmentTx, setCoreStatusTx, updateSegmentTx } from "./save";
import type { SegmentInput } from "./validate";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const tech = { actor: "test-tech", role: "TECH" as const, reason: "integration test" };

const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

/** รัน fn ใน auditedTransaction แล้ว rollback เสมอ */
async function rolledBack(actor: typeof kbt | typeof tech, fn: (tx: TX) => Promise<void>) {
  await expect(
    auditedTransaction(actor, async (tx) => {
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

const sample: SegmentInput = {
  nodeA: "จุดทดสอบ (ตัวอย่าง) ก",
  nodeB: "จุดทดสอบ (ตัวอย่าง) ข",
  cableType: "ADSS",
  fiberStandard: "G.652D",
  totalCores: 12,
  distanceKm: "3.250",
  regionId: null,
  province: "ราชบุรี",
  district: "บ้านโป่ง",
  note: null,
};

describe.skipIf(!reachable)("fiber save (DB)", () => {
  afterAll(() => db.$disconnect());

  it("สร้างเส้นทาง: core ว่างครบตามจำนวน หาเขตจากจังหวัด/อำเภอ บันทึก audit; ซ้ำเส้นทางเดิม (กลับทิศ) ไม่ได้", async () => {
    const before = { segments: await db.fiberSegment.count(), audit: await db.auditLog.count() };
    await rolledBack(kbt, async (tx) => {
      const r = await createSegmentTx(tx, sample);
      if (!("ok" in r)) throw new Error("สร้างไม่สำเร็จ");
      const s = await tx.fiberSegment.findUniqueOrThrow({ where: { id: r.id }, include: { region: true, coreAssignments: true } });
      expect(s.region?.code).toBe("กฟก.3");
      expect(s.coreAssignments.map((c) => c.coreNumber).sort((a, b) => a! - b!)).toEqual(Array.from({ length: 12 }, (_, i) => i + 1));
      expect(s.coreAssignments.every((c) => c.status === "FREE")).toBe(true);
      expect(await tx.auditLog.count({ where: { actor: "test-kbt", entity: "FiberSegment", entityId: r.id } })).toBe(1);
      expect(await tx.auditLog.count({ where: { actor: "test-kbt", entity: "CoreAssignment" } })).toBe(12);
      // แจ้ง กบข./กดส. ครั้งเดียวที่เส้นทาง ไม่แจ้งราย core
      const notis = await tx.notification.findMany({ where: { payload: { path: ["segmentId"], equals: r.id } }, select: { type: true, recipientUnit: true } });
      expect(notis.map((n) => `${n.type}:${n.recipientUnit}`).sort()).toEqual(["ROUTE_CHANGED:KBK", "ROUTE_CHANGED:KDS"]);

      expect(await createSegmentTx(tx, { ...sample, nodeA: sample.nodeB.toUpperCase(), nodeB: `  ${sample.nodeA}` })).toMatchObject({ errors: { nodeB: expect.any(String) } });
      expect(await createSegmentTx(tx, { ...sample, regionId: "no-such-region" })).toEqual({ errors: { regionId: "เขตไม่ถูกต้อง" } });
    });
    expect(await db.fiberSegment.count()).toBe(before.segments);
    expect(await db.auditLog.count()).toBe(before.audit);
  });

  it("แก้ไขเส้นทาง: เพิ่ม/ลดจำนวน core; ลดไม่ได้ถ้า core ท้ายเส้นไม่ว่าง; ลบได้เมื่อไม่ถูกใช้", async () => {
    await rolledBack(kbt, async (tx) => {
      const r = await createSegmentTx(tx, sample);
      if (!("ok" in r)) throw new Error("สร้างไม่สำเร็จ");
      const count = () => tx.coreAssignment.count({ where: { segmentId: r.id } });

      expect(await updateSegmentTx(tx, r.id, { ...sample, totalCores: 14, distanceKm: "3.300" })).toEqual({ ok: true });
      expect(await count()).toBe(14);
      expect(await tx.auditLog.count({ where: { entity: "FiberSegment", entityId: r.id, field: "distanceKm" } })).toBe(1);

      expect(await setCoreStatusTx(tx, r.id, 14, "RESERVED")).toEqual({ ok: true });
      expect(await updateSegmentTx(tx, r.id, { ...sample, totalCores: 12 })).toMatchObject({ errors: { totalCores: expect.stringContaining("core 14") } });
      expect(await deleteSegmentTx(tx, r.id)).toMatchObject({ message: expect.stringContaining("ไม่ว่าง") });

      expect(await setCoreStatusTx(tx, r.id, 14, "FREE")).toEqual({ ok: true });
      expect(await setCoreStatusTx(tx, r.id, 15, "FREE")).toMatchObject({ message: expect.any(String) });
      expect(await updateSegmentTx(tx, r.id, { ...sample, totalCores: 12 })).toEqual({ ok: true });
      expect(await count()).toBe(12);

      expect(await deleteSegmentTx(tx, r.id)).toEqual({ ok: true });
      expect(await tx.fiberSegment.findUnique({ where: { id: r.id } })).toBeNull();
      expect(await updateSegmentTx(tx, r.id, sample)).toMatchObject({ message: expect.any(String) });
    });
  });

  it("เส้นทางที่มีรายการบริการในสัญญา ลบไม่ได้", async () => {
    const used = await db.fiberSegment.findFirstOrThrow({ where: { lineItems: { some: {} } }, select: { id: true } });
    await rolledBack(kbt, async (tx) => {
      expect(await deleteSegmentTx(tx, used.id)).toMatchObject({ message: expect.stringContaining("รายการบริการในสัญญา") });
    });
  });

  it("ระบุเลข core ของรายการที่รอระบุ → ใช้งาน, เอาเลขออก → กลับเป็นรอระบุ; core ที่ผูกสัญญาตั้งสถานะเองไม่ได้; บันทึก/ลบผล OTDR", async () => {
    const p = await db.coreAssignment.findFirstOrThrow({ where: { coreNumber: null, serviceLineItemId: { not: null } }, select: { segmentId: true, serviceLineItemId: true } });
    const segmentId = p.segmentId;
    const lineItemId = p.serviceLineItemId!;
    const before = await db.coreAssignment.groupBy({ by: ["status"], where: { segmentId }, _count: { _all: true } });
    const quota = await db.coreAssignment.count({ where: { segmentId, serviceLineItemId: lineItemId } });
    const freeNumbers = (await db.coreAssignment.findMany({ where: { segmentId, status: "FREE", serviceLineItemId: null }, orderBy: { coreNumber: "asc" }, select: { coreNumber: true } })).map((c) => c.coreNumber!);
    const pick = freeNumbers.slice(0, quota);
    expect(pick.length).toBe(quota);

    await rolledBack(tech, async (tx) => {
      const own = () => tx.coreAssignment.findMany({ where: { segmentId, serviceLineItemId: lineItemId }, orderBy: { coreNumber: "asc" }, select: { coreNumber: true, status: true } });

      expect(await assignLineCoresTx(tx, segmentId, lineItemId, pick)).toEqual({ ok: true });
      expect(await own()).toEqual(pick.map((n) => ({ coreNumber: n, status: "IN_USE" })));
      // ฝ่ายเทคนิคแก้เอง ไม่แจ้งเตือนตัวเอง แต่ต้องมี audit
      expect(await tx.auditLog.count({ where: { actor: "test-tech", entity: "CoreAssignment" } })).toBeGreaterThanOrEqual(quota);

      expect(await setCoreStatusTx(tx, segmentId, pick[0], "FAULTY")).toMatchObject({ message: expect.stringContaining("ตามสัญญา") });
      expect(await assignLineCoresTx(tx, segmentId, lineItemId, [...pick, freeNumbers[quota] ?? 999])).toMatchObject({ errors: { cores: expect.any(String) } });

      const loss = await addLossTx(tx, segmentId, { coreNumber: pick[0], measuredAt: "2026-11-01", lossDb: "3.25" });
      expect(loss).toEqual({ ok: true });
      const rec = await tx.coreLossRecord.findFirstOrThrow({ where: { coreAssignment: { segmentId, coreNumber: pick[0] } } });
      expect(rec.lossDb.toString()).toBe("3.25");
      expect(await addLossTx(tx, segmentId, { coreNumber: 999, measuredAt: "2026-11-01", lossDb: "1" })).toMatchObject({ errors: { coreNumber: expect.any(String) } });
      expect(await deleteLossTx(tx, "other-segment", rec.id)).toMatchObject({ message: expect.any(String) });
      expect(await deleteLossTx(tx, segmentId, rec.id)).toEqual({ ok: true });

      expect(await assignLineCoresTx(tx, segmentId, lineItemId, [])).toEqual({ ok: true });
      expect(await own()).toEqual(Array.from({ length: quota }, () => ({ coreNumber: null, status: "PENDING" })));
      expect(await tx.coreAssignment.count({ where: { segmentId, status: "FREE" } })).toBe(freeNumbers.length);
    });
    expect(await db.coreAssignment.groupBy({ by: ["status"], where: { segmentId }, _count: { _all: true } })).toEqual(before);
  });
});
