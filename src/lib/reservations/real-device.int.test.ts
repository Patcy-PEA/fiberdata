/**
 * Integration test กับฐานข้อมูลจริง — rollback ทุกครั้ง ไม่ทิ้งข้อมูล
 * จอง/บันทึกใช้งาน port บนอุปกรณ์เริ่มต้น (new:<siteId>) ที่ยังไม่ถูกสร้าง → สร้างอุปกรณ์ + ใบจองใน tx เดียว
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { createRouteTx, SaveRollback } from "@/lib/bandwidth/save";
import { NEW_DEVICE_PREFIX } from "@/lib/bandwidth/standard";
import { createPortReservationTx } from "./save";
import { withRealDevice } from "./real-device";
import type { ReservationInput } from "./validate";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

async function rolledBack(fn: (tx: TX) => Promise<void>) {
  await expect(
    auditedTransaction(kbt, async (tx) => {
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

const input: ReservationInput = { requesterName: "ผู้ขอ (ตัวอย่าง)", phone: null, orgKind: "INTERNAL", orgName: "หน่วยงานตัวอย่าง", customerId: null, reason: "จองให้งานทดสอบ (ตัวอย่าง)" };

async function route(tx: TX) {
  const stamp = Date.now();
  const a = await tx.site.create({ data: { name: "สฟฟ.ทดสอบจอง ก (ตัวอย่าง)", nameKey: `test-rsv-a-${stamp}` } });
  const b = await tx.site.create({ data: { name: "สฟฟ.ทดสอบจอง ข (ตัวอย่าง)", nameKey: `test-rsv-b-${stamp}` } });
  const made = await createRouteTx(tx, { origin: `ทดสอบจอง ก ${stamp} (ตัวอย่าง)`, destination: `ทดสอบจอง ข ${stamp} (ตัวอย่าง)`, originSiteId: a.id, destinationSiteId: b.id, regionId: null, province: null, district: null, note: null }, "test");
  if (!("ok" in made)) throw new Error("route " + JSON.stringify(made));
  return { routeId: made.id, siteA: a.id };
}

afterAll(() => db.$disconnect());

describe.skipIf(!reachable)("จอง port บนอุปกรณ์เริ่มต้น (integration)", () => {
  it("new:<siteId> → สร้าง OT Switch แล้วจอง port ในใบเดียว", async () => {
    await rolledBack(async (tx) => {
      const f = await route(tx);
      const r = await withRealDevice(tx, `${NEW_DEVICE_PREFIX}${f.siteA}`, f.routeId, "test-kbt", (id) => createPortReservationTx(tx, id, [2], input, "test-kbt"));
      expect("ok" in r).toBe(true);
      const dev = await tx.bandwidthDevice.findFirstOrThrow({ where: { siteId: f.siteA, kind: "ACCESS_SWITCH" } });
      expect(await tx.bandwidthPort.count({ where: { deviceId: dev.id, portNo: 2, reservationId: { not: null } } })).toBe(1);
    });
  });

  it("จองไม่ผ่าน (port เกินจำนวน) → throw SaveRollback; ไม่มี routeId/ไม่ใช่ปลายเส้นทาง → แจ้งผิดพลาด ไม่สร้างอุปกรณ์", async () => {
    await rolledBack(async (tx) => {
      const f = await route(tx);
      await expect(withRealDevice(tx, `${NEW_DEVICE_PREFIX}${f.siteA}`, f.routeId, "test-kbt", (id) => createPortReservationTx(tx, id, [999], input, "test-kbt"))).rejects.toBeInstanceOf(SaveRollback);
      expect(await withRealDevice(tx, `${NEW_DEVICE_PREFIX}${f.siteA}`, "", "test-kbt", async () => ({ ok: true, id: "x" }))).toHaveProperty("message");
    });
  });
});
