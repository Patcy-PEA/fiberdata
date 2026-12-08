/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + migrate แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { addPairPortTx, createDeviceTx, createRouteTx, linkRouteEndNewSiteTx, linkRouteEndTx, pairPortsTx, repairPortsTx, saveRoutePortTx, SaveRollback, setPortTx, unpairPortTx } from "./save";
import { NEW_DEVICE_PREFIX } from "./standard";
import { createPortReservationTx } from "@/lib/reservations/save";
import type { PortInput } from "./validate";

class Rollback extends Error {}
const tech = { actor: "test-tech", role: "TECH" as const, reason: "integration test" };
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

async function rolledBack(fn: (tx: TX) => Promise<void>) {
  await expect(
    auditedTransaction(tech, async (tx) => {
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

const port = (routeId: string | null): PortInput => ({ status: "IN_USE", ownerType: "PEA", ownerCustomerId: null, ownerName: "INMS", ownerUnit: null, contractId: null, routeId, serviceType: null, serviceTypeOther: null, note: null });

/** เส้นทางสองปลาย + อุปกรณ์ที่ต้นทาง/ปลายทาง (ข้อมูลตัวอย่าง) */
async function fixture(tx: TX) {
  const stamp = Date.now();
  const a = await tx.site.create({ data: { name: "สฟฟ.ทดสอบคู่ ก (ตัวอย่าง)", nameKey: `test-pair-a-${stamp}` } });
  const b = await tx.site.create({ data: { name: "สฟฟ.ทดสอบคู่ ข (ตัวอย่าง)", nameKey: `test-pair-b-${stamp}` } });
  const made = await createRouteTx(tx, { origin: `ทดสอบคู่ ก ${stamp} (ตัวอย่าง)`, destination: `ทดสอบคู่ ข ${stamp} (ตัวอย่าง)`, originSiteId: a.id, destinationSiteId: b.id, regionId: null, province: null, district: null, note: null }, "test");
  if (!("ok" in made)) throw new Error("route " + JSON.stringify(made));
  const route = { id: made.id };
  const dev = async (siteId: string) => {
    const d = await createDeviceTx(tx, { siteId, kind: "ACCESS_SWITCH", name: "OT Switch", portCount: 8, note: null }, "test");
    if (!("ok" in d)) throw new Error("device");
    return d.id;
  };
  const [da, db_] = [await dev(a.id), await dev(b.id)];
  const at = async (deviceId: string, n: number, routeId: string | null = route.id) => {
    await setPortTx(tx, deviceId, n, port(routeId), "test");
    return (await tx.bandwidthPort.findUniqueOrThrow({ where: { deviceId_portNo: { deviceId, portNo: n } } })).id;
  };
  return { route, da, db: db_, at, siteB: b.id };
}

const keyOf = async (tx: TX, id: string) => (await tx.bandwidthPort.findUniqueOrThrow({ where: { id }, select: { pairKey: true } })).pairKey;

afterAll(() => db.$disconnect());

describe.skipIf(!reachable)("คู่ port ของวงจร (integration)", () => {
  it("จับคู่ต้นทาง ↔ ปลายทาง แล้วจับคู่ใหม่ → คู่เดิมถูกแยก; แยกคู่ได้", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const a1 = await f.at(f.da, 1);
      const z3 = await f.at(f.db, 3);
      const z4 = await f.at(f.db, 4);
      expect(await pairPortsTx(tx, f.route.id, a1, z3, "test")).toEqual({ ok: true });
      const k = await keyOf(tx, a1);
      expect(k).toBeTruthy();
      expect(await keyOf(tx, z3)).toBe(k);
      // จับคู่ a1 กับ z4 → z3 ไม่มีคู่แล้ว
      expect(await pairPortsTx(tx, f.route.id, a1, z4, "test")).toEqual({ ok: true });
      expect(await keyOf(tx, z3)).toBeNull();
      expect(await keyOf(tx, z4)).toBe(await keyOf(tx, a1));
      expect(await unpairPortTx(tx, f.route.id, z4, "test")).toEqual({ ok: true });
      expect([await keyOf(tx, a1), await keyOf(tx, z4)]).toEqual([null, null]);
    });
  });

  it("repairPortsTx: เปลี่ยนคู่จากฝั่งใดก็ได้ (ลำดับต้นทาง/ปลายทางหาเอง) — คู่เดิมถูกแยก", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const a1 = await f.at(f.da, 1);
      const z3 = await f.at(f.db, 3);
      const z4 = await f.at(f.db, 4);
      await pairPortsTx(tx, f.route.id, a1, z3, "test");
      expect(await repairPortsTx(tx, f.route.id, a1, z4, "test")).toEqual({ ok: true }); // จากฝั่งต้นทาง
      expect(await keyOf(tx, z3)).toBeNull();
      expect(await keyOf(tx, z4)).toBe(await keyOf(tx, a1));
      expect(await repairPortsTx(tx, f.route.id, z4, a1, "test")).toEqual({ ok: true }); // จากฝั่งปลายทาง
    });
  });

  it("ปฏิเสธ: port อยู่ผิดปลาย / ไม่ใช่ของเส้นทางนี้", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const a1 = await f.at(f.da, 1);
      const a2 = await f.at(f.da, 2);
      const z5 = await f.at(f.db, 5, null);
      expect(await pairPortsTx(tx, f.route.id, a1, a2, "test")).toHaveProperty("errors.z");
      expect(await pairPortsTx(tx, f.route.id, a1, z5, "test")).toHaveProperty("errors.z");
    });
  });

  it("บันทึก port อีกปลายพร้อมจับคู่ (pairWith) — รวมอุปกรณ์เริ่มต้น new:… ที่สร้างตอนบันทึก", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await tx.bandwidthDevice.delete({ where: { id: f.db } }); // ปลายทางยังไม่มีอุปกรณ์
      const a1 = await f.at(f.da, 1);
      expect(await saveRoutePortTx(tx, f.route.id, true, `${NEW_DEVICE_PREFIX}${f.siteB}`, 3, port(f.route.id), "test", a1)).toEqual({ ok: true });
      const z3 = await tx.bandwidthPort.findFirstOrThrow({ where: { routeId: f.route.id, portNo: 3, device: { siteId: f.siteB } }, select: { pairKey: true } });
      expect(z3.pairKey).toBeTruthy();
      expect(z3.pairKey).toBe(await keyOf(tx, a1));
    });
  });

  it("pairWith ผิด (port ปลายเดียวกัน) → throw SaveRollback ไม่บันทึก port", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const a1 = await f.at(f.da, 1);
      await expect(saveRoutePortTx(tx, f.route.id, true, f.da, 2, port(f.route.id), "test", a1)).rejects.toBeInstanceOf(SaveRollback);
    });
  });

  it("addPairPortTx: ปลายทางยังไม่ผูกสถานที่ → ผูกสถานที่ + สร้างอุปกรณ์ + คัดลอกผู้ใช้งาน + จับคู่", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await tx.bandwidthDevice.delete({ where: { id: f.db } });
      await tx.bandwidthRoute.update({ where: { id: f.route.id }, data: { destinationSiteId: null } });
      const a1 = await f.at(f.da, 1);
      expect(await addPairPortTx(tx, f.route.id, a1, `${NEW_DEVICE_PREFIX}${f.siteB}`, 5, "test")).toEqual({ ok: true });
      expect((await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: f.route.id } })).destinationSiteId).toBe(f.siteB);
      const z5 = await tx.bandwidthPort.findFirstOrThrow({ where: { routeId: f.route.id, portNo: 5, device: { siteId: f.siteB } } });
      expect(z5.ownerName).toBe("INMS"); // คัดลอกจาก port คู่
      expect(z5.pairKey).toBe(await keyOf(tx, a1));
    });
  });

  it("addPairPortTx: บันทึก port ไม่ผ่าน (port เกินจำนวน) → throw SaveRollback", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const a1 = await f.at(f.da, 1);
      await expect(addPairPortTx(tx, f.route.id, a1, f.db, 99, "test")).rejects.toBeInstanceOf(SaveRollback);
    });
  });

  it("linkRouteEndTx: ผูกได้เฉพาะปลายที่ยังไม่ผูก และไม่ใช่สถานที่เดียวกับอีกปลาย", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      expect(await linkRouteEndTx(tx, f.route.id, "destinationSiteId", f.siteB)).toHaveProperty("message"); // ผูกแล้ว
      const route = await tx.bandwidthRoute.update({ where: { id: f.route.id }, data: { destinationSiteId: null }, select: { originSiteId: true } });
      expect(await linkRouteEndTx(tx, f.route.id, "destinationSiteId", route.originSiteId!)).toHaveProperty("errors.siteId");
      expect(await linkRouteEndTx(tx, f.route.id, "destinationSiteId", f.siteB)).toEqual({ ok: true });
      expect((await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: f.route.id } })).destinationSiteId).toBe(f.siteB);
    });
  });

  it("linkRouteEndNewSiteTx: เพิ่มสถานที่ใหม่ชื่อปลายแล้วผูก; ชื่อซ้ำใช้สถานที่เดิม", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await tx.bandwidthRoute.update({ where: { id: f.route.id }, data: { destinationSiteId: null } });
      const name = `สฟฟ.ทดสอบเพิ่มใหม่ ${Date.now()} (ตัวอย่าง)`;
      const made = await linkRouteEndNewSiteTx(tx, f.route.id, "destinationSiteId", name);
      expect(made).toMatchObject({ ok: true });
      const siteId = (made as { siteId: string }).siteId;
      expect((await tx.site.findUniqueOrThrow({ where: { id: siteId } })).name).toBe(name);
      expect((await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: f.route.id } })).destinationSiteId).toBe(siteId);
      // ชื่อเดิมอีกครั้ง (เส้นทางอื่นที่ปลายยังว่าง) → ไม่สร้างซ้ำ
      await tx.bandwidthRoute.update({ where: { id: f.route.id }, data: { destinationSiteId: null } });
      expect(await linkRouteEndNewSiteTx(tx, f.route.id, "destinationSiteId", name)).toEqual({ ok: true, siteId });
    });
  });

  it("บันทึกบริษัทใช้งานจากหน้าเส้นทาง (routeId) → port เป็นของเส้นทาง; จับคู่แล้ว port ปลายทางอยู่ในใบเดียวกัน", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const input = { requesterName: "ผู้ทดสอบ (ตัวอย่าง)", phone: null, orgKind: "EXTERNAL" as const, orgName: "หน่วยงานทดสอบ (ตัวอย่าง)", customerId: null, reason: "ทดสอบ" };
      const made = await createPortReservationTx(tx, f.da, [7], input, "test", { observed: true, usedSince: new Date(), routeId: f.route.id });
      expect(made).toMatchObject({ ok: true });
      const a7 = await tx.bandwidthPort.findUniqueOrThrow({ where: { deviceId_portNo: { deviceId: f.da, portNo: 7 } } });
      expect(a7.routeId).toBe(f.route.id);
      expect(await addPairPortTx(tx, f.route.id, a7.id, f.db, 2, "test")).toEqual({ ok: true });
      const z2 = await tx.bandwidthPort.findUniqueOrThrow({ where: { deviceId_portNo: { deviceId: f.db, portNo: 2 } } });
      expect(z2.reservationId).toBe(a7.reservationId);
      expect(z2.pairKey).toBe(await keyOf(tx, a7.id));
    });
  });

  it("ย้าย port ไปเส้นทางอื่น/ไม่มีเส้นทาง → หลุดจากคู่", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const a1 = await f.at(f.da, 1);
      const z3 = await f.at(f.db, 3);
      await pairPortsTx(tx, f.route.id, a1, z3, "test");
      await f.at(f.db, 3, null);
      expect(await keyOf(tx, z3)).toBeNull();
    });
  });
});
