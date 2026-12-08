/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + migrate แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { createDeviceTx, createRouteTx, pairPortsTx, setPortTx, unpairPortTx } from "./save";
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
  return { route, da, db: db_, at };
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
