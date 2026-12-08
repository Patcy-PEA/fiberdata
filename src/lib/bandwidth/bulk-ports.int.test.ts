/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + migrate แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลในฐานข้อมูล
 * ครอบ saveRoutePortsTx: กำหนดสถานะหลาย port พร้อมกัน (ปุ่ม "เลือกหลาย port" หน้าเส้นทาง)
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { createDeviceTx, createRouteTx, saveRoutePortsTx, SaveRollback, setPortTx } from "./save";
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

const pea = (routeId: string | null): PortInput => ({ status: "IN_USE", ownerType: "PEA", ownerCustomerId: null, ownerName: "INMS", ownerUnit: "กฟจ.ทดสอบ (ตัวอย่าง)", contractId: null, routeId, serviceType: null, serviceTypeOther: null, note: null });
const faulty: PortInput = { status: "FAULTY", ownerType: null, ownerCustomerId: null, ownerName: null, ownerUnit: null, contractId: null, routeId: null, serviceType: null, serviceTypeOther: null, note: "สายขาด (ตัวอย่าง)" };

/** เส้นทางสองเส้น (ต้นทางเดียวกัน) + อุปกรณ์ที่ต้นทาง 8 port (ข้อมูลตัวอย่าง) */
async function fixture(tx: TX) {
  const stamp = Date.now();
  const a = await tx.site.create({ data: { name: "สฟฟ.ทดสอบหลาย port ก (ตัวอย่าง)", nameKey: `test-bulk-a-${stamp}` } });
  const b = await tx.site.create({ data: { name: "สฟฟ.ทดสอบหลาย port ข (ตัวอย่าง)", nameKey: `test-bulk-b-${stamp}` } });
  const c = await tx.site.create({ data: { name: "สฟฟ.ทดสอบหลาย port ค (ตัวอย่าง)", nameKey: `test-bulk-c-${stamp}` } });
  const route = async (dest: typeof b, tag: string) => {
    const made = await createRouteTx(tx, { origin: `ทดสอบหลาย port ก ${stamp}`, destination: `ทดสอบหลาย port ${tag} ${stamp}`, originSiteId: a.id, destinationSiteId: dest.id, regionId: null, province: null, district: null, note: null }, "test");
    if (!("ok" in made)) throw new Error("route " + JSON.stringify(made));
    return made.id;
  };
  const [r1, r2] = [await route(b, "ข"), await route(c, "ค")];
  const d = await createDeviceTx(tx, { siteId: a.id, kind: "ACCESS_SWITCH", name: "OT Switch", portCount: 8, note: null }, "test");
  if (!("ok" in d)) throw new Error("device");
  return { r1, r2, device: d.id };
}

const rowOf = (tx: TX, deviceId: string, portNo: number) => tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId, portNo } } });

afterAll(() => db.$disconnect());

describe.skipIf(!reachable)("กำหนดสถานะหลาย port พร้อมกัน (integration)", () => {
  it("กฟภ. ใช้งานหลาย port → สร้างแถวของเส้นทางนี้ทุก port; ชำรุดหลาย port → ไม่ผูกเส้นทาง", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      expect(await saveRoutePortsTx(tx, f.r1, f.device, [1, 2, 3], pea(f.r1), "test")).toEqual({ ok: true });
      for (const n of [1, 2, 3]) expect(await rowOf(tx, f.device, n)).toMatchObject({ status: "IN_USE", ownerType: "PEA", routeId: f.r1 });
      expect(await saveRoutePortsTx(tx, f.r1, f.device, [4, 5], faulty, "test")).toEqual({ ok: true });
      for (const n of [4, 5]) expect(await rowOf(tx, f.device, n)).toMatchObject({ status: "FAULTY", routeId: null });
    });
  });

  it("ว่าง: ล้างทุก port ที่เลือก ข้าม port ที่ว่างอยู่แล้ว", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      await saveRoutePortsTx(tx, f.r1, f.device, [1, 2], pea(f.r1), "test");
      expect(await saveRoutePortsTx(tx, f.r1, f.device, [1, 2, 6], "FREE", "test")).toEqual({ ok: true });
      for (const n of [1, 2, 6]) expect(await rowOf(tx, f.device, n)).toBeNull();
    });
  });

  it("port เป็นของเส้นทางอื่น/เลขเกินจำนวน port → throw SaveRollback (ไม่เปลี่ยน port ที่เหลือ)", async () => {
    const f = await auditedTransaction(tech, async (tx) => {
      const x = await fixture(tx);
      await setPortTx(tx, x.device, 2, pea(x.r2), "test");
      await expect(saveRoutePortsTx(tx, x.r1, x.device, [1, 2], pea(x.r1), "test")).rejects.toBeInstanceOf(SaveRollback);
      await expect(saveRoutePortsTx(tx, x.r1, x.device, [1, 99], pea(x.r1), "test")).rejects.toBeInstanceOf(SaveRollback);
      throw new Rollback();
    }).catch((e) => e);
    expect(f).toBeInstanceOf(Rollback);
  });

  it("ไม่เลือก port เลย → ข้อความให้เลือก ไม่เขียนอะไร", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      expect(await saveRoutePortsTx(tx, f.r1, f.device, [], pea(f.r1), "test")).toEqual({ message: "เลือก port อย่างน้อย 1 port" });
    });
  });
});
