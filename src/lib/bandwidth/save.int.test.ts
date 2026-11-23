/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + migrate แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { deleteContractsTx } from "@/lib/contracts/delete";
import { db, type TX } from "@/lib/db";
import { clearPortTx, createDeviceTx, deleteDeviceTx, movePortTx, setPortTx, updateDeviceTx } from "./save";
import { type DeviceInput, type PortInput } from "./validate";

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

/** สถานที่ + คู่สัญญา + สัญญาตัวอย่างที่มีวงจร Bandwidth 2 วงจร (ต้นทาง–ปลายทาง และจุดเดียว) */
async function fixture(tx: TX) {
  const site = await tx.site.create({ data: { name: "สฟฟ.ทดสอบ Bandwidth (ตัวอย่าง)", nameKey: `test-bw-${Date.now()}` } });
  const customer = await tx.customer.create({ data: { companyName: "บริษัท ตัวอย่าง Bandwidth จำกัด" } });
  const other = await tx.customer.create({ data: { companyName: "บริษัท ตัวอย่างอื่น จำกัด" } });
  const contract = await tx.contract.create({ data: { contractNo: `ทดสอบ-BW-${Date.now()}`, customerId: customer.id } });
  const rev = await tx.contractRevision.create({ data: { contractId: contract.id, revisionNo: 0, revisionType: "ORIGINAL" } });
  const phase = await tx.revisionPhase.create({ data: { revisionId: rev.id, phaseNo: 1, monthlyTotal: "8230" } });
  for (const [i, [origin, destination, mbps]] of ([["บุรีรัมย์ 1", "บุรีรัมย์ 2", "2"], ["สนญ.", null, "2"]] as const).entries())
    await tx.serviceLineItem.create({ data: { phaseId: phase.id, lineNo: i + 1, serviceType: "BANDWIDTH", origin, destination, quantity: mbps, quantityUnit: "MBPS", monthlyAmount: "4115" } });
  return { site, customer, other, contract };
}

const device = (siteId: string, o: Partial<DeviceInput> = {}): DeviceInput => ({ siteId, kind: "ROUTER", name: "Router ทดสอบ", standard: true, atOffice: false, portCount: 16, note: null, ...o });
const port = (o: Partial<PortInput> = {}): PortInput => ({
  ownerType: "PEA",
  ownerCustomerId: null,
  ownerName: "INMS",
  contractId: null,
  lineOrigin: null,
  lineDestination: null,
  serviceType: null,
  serviceTypeOther: null,
  note: null,
  ...o,
});
const ok = <T extends object>(r: T) => {
  expect(r).toHaveProperty("ok", true);
  return r as Extract<T, { ok: true }>;
};

afterAll(() => db.$disconnect());

describe.skipIf(!reachable)("bandwidth save (integration)", () => {
  it("กำหนด port: ระบบงาน กฟภ. / คู่สัญญา+สัญญา+วงจร, ตรวจวงจรต้องอยู่ในสัญญา", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const { id } = ok(await createDeviceTx(tx, device(f.site.id), "test-tech"));
      ok(await setPortTx(tx, id, 7, port(), "test-tech"));
      const contractPort = port({ ownerType: "CUSTOMER", ownerName: null, ownerCustomerId: f.customer.id, contractId: f.contract.id, lineOrigin: "บุรีรัมย์  1", lineDestination: "บุรีรัมย์ 2", serviceType: "L2VPN_P2P" });
      ok(await setPortTx(tx, id, 3, contractPort, "test-tech"));
      ok(await setPortTx(tx, id, 4, { ...contractPort, lineOrigin: "สนญ.", lineDestination: null }, "test-tech"));

      expect(await setPortTx(tx, id, 5, { ...contractPort, lineOrigin: "ไม่มีวงจรนี้" }, "test-tech")).toHaveProperty("errors.circuit");
      expect(await setPortTx(tx, id, 5, { ...contractPort, ownerCustomerId: f.other.id }, "test-tech")).toHaveProperty("errors.contractId");
      expect(await setPortTx(tx, id, 17, port(), "test-tech")).toHaveProperty("message");

      // แก้ port เดิม = อัปเดตแถวเดิม ไม่สร้างซ้ำ
      ok(await setPortTx(tx, id, 7, port({ ownerName: "CSCS/SCPS" }), "test-tech"));
      const rows = await tx.bandwidthPort.findMany({ where: { deviceId: id }, orderBy: { portNo: "asc" }, select: { portNo: true, ownerName: true } });
      expect(rows.map((r) => r.portNo)).toEqual([3, 4, 7]);
      expect(rows[2].ownerName).toBe("CSCS/SCPS");
      expect(await tx.auditLog.count({ where: { entity: "BandwidthPort" } })).toBeGreaterThan(0);
    });
  });

  it("ย้าย / ล้าง port, ลดจำนวน port ต่ำกว่า port ที่ใช้ไม่ได้, ลบอุปกรณ์ได้เมื่อ port ว่างหมด", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const { id } = ok(await createDeviceTx(tx, device(f.site.id, { kind: "ACCESS_SWITCH", portCount: 48 }), "test-tech"));
      ok(await setPortTx(tx, id, 40, port(), "test-tech"));
      expect(await updateDeviceTx(tx, id, device(f.site.id, { kind: "ACCESS_SWITCH", portCount: 24 }))).toHaveProperty("errors.portCount");
      expect(await movePortTx(tx, id, 40, 49)).toHaveProperty("errors.to");
      ok(await movePortTx(tx, id, 40, 2));
      ok(await updateDeviceTx(tx, id, device(f.site.id, { kind: "ACCESS_SWITCH", portCount: 24 })));
      expect(await deleteDeviceTx(tx, id)).toHaveProperty("message");
      ok(await clearPortTx(tx, id, 2));
      ok(await deleteDeviceTx(tx, id));
      expect(await tx.bandwidthDevice.count({ where: { id } })).toBe(0);
    });
  });

  it("ลบสัญญา → port ตัดสัญญา/วงจรออก; ลบคู่สัญญา → port กลับเป็นว่าง", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const { id } = ok(await createDeviceTx(tx, device(f.site.id), "test-tech"));
      const p = port({ ownerType: "CUSTOMER", ownerName: null, ownerCustomerId: f.customer.id, contractId: f.contract.id, lineOrigin: "สนญ." });
      ok(await setPortTx(tx, id, 1, p, "test-tech"));
      await deleteContractsTx(tx, [f.contract.id]);
      expect(await tx.bandwidthPort.findFirst({ where: { deviceId: id, portNo: 1 }, select: { ownerCustomerId: true, contractId: true, lineOrigin: true } })).toEqual({
        ownerCustomerId: f.customer.id,
        contractId: null,
        lineOrigin: null,
      });
      await deleteContractsTx(tx, [], f.customer.id);
      expect(await tx.bandwidthPort.count({ where: { deviceId: id } })).toBe(0);
    });
  });
});

