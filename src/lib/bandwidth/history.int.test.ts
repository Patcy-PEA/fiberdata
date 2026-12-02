/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + migrate แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 * removedPortIdsOfRoute: หา port ที่เคยถูกล้างออกจากเส้นทางนี้จาก AuditLog (ไว้แสดงประวัติ "ล้างการใช้งาน") โดยไม่ปนเส้นทางอื่น
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { removedPortIdsOfRoute } from "./load-routes";
import { clearPortTx, createDeviceTx, createRouteTx, setPortTx } from "./save";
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

const ok = <T extends object>(r: T) => {
  expect(r).toHaveProperty("ok", true);
  return r as Extract<T, { ok: true }>;
};
const port = (routeId: string): PortInput => ({ status: "IN_USE", ownerType: "PEA", ownerCustomerId: null, ownerName: "INMS", contractId: null, routeId, serviceType: null, serviceTypeOther: null, note: null });
const routeInput = (origin: string) => ({ origin, destination: null, originSiteId: null, destinationSiteId: null, regionId: null, province: null, district: null, note: null });

afterAll(() => db.$disconnect());

describe.skipIf(!reachable)("removedPortIdsOfRoute (integration)", () => {
  it("port ที่ล้างออกแล้วของเส้นทางนี้ถูกหาเจอ; port ที่ยังอยู่/ของเส้นทางอื่น/ไม่เคยผูกเส้นทางไม่ติดมา", async () => {
    await rolledBack(async (tx) => {
      const site = await tx.site.create({ data: { name: "สฟฟ.ทดสอบประวัติ (ตัวอย่าง)", nameKey: `test-bw-hist-${Date.now()}` } });
      const a = ok(await createRouteTx(tx, routeInput("ทดสอบประวัติ ก (ตัวอย่าง)"), "t")).id;
      const b = ok(await createRouteTx(tx, routeInput("ทดสอบประวัติ ข (ตัวอย่าง)"), "t")).id;
      const dev = ok(await createDeviceTx(tx, { siteId: site.id, kind: "ROUTER", name: "Router ทดสอบ", standard: true, atOffice: false, portCount: 8, note: null }, "t")).id;
      ok(await setPortTx(tx, dev, 1, port(a), "t")); // ของ a ถูกล้าง
      ok(await setPortTx(tx, dev, 2, port(a), "t")); // ของ a ยังอยู่
      ok(await setPortTx(tx, dev, 3, port(b), "t")); // ของ b ถูกล้าง
      const id = async (portNo: number) => (await tx.bandwidthPort.findFirstOrThrow({ where: { deviceId: dev, portNo }, select: { id: true } })).id;
      const [p1, p2, p3] = [await id(1), await id(2), await id(3)];
      ok(await clearPortTx(tx, dev, 1));
      ok(await clearPortTx(tx, dev, 3));

      expect(await removedPortIdsOfRoute(a, tx)).toEqual([p1]);
      expect(await removedPortIdsOfRoute(b, tx)).toEqual([p3]);
      expect(await removedPortIdsOfRoute(a, tx)).not.toContain(p2);
    });
  });
});
