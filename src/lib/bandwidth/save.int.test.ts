/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + migrate แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { deleteContractsTx } from "@/lib/contracts/delete";
import { db, type TX } from "@/lib/db";
import { clearPortTx, createDeviceTx, createRouteTx, ensureRouteDeviceTx, deleteDeviceTx, deleteRouteTx, movePortTx, saveRoutePortTx, setPortTx, updateDeviceTx, updateRouteTx } from "./save";
import { type DeviceInput, type PortInput, type RouteInput } from "./validate";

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
  status: "IN_USE",
  ownerType: "PEA",
  ownerCustomerId: null,
  ownerName: "INMS",
  contractId: null,
  routeId: null,
  serviceType: null,
  serviceTypeOther: null,
  note: null,
  ...o,
});
const route = (o: Partial<RouteInput> = {}): RouteInput => ({ origin: "ทดสอบ เส้นทาง ก (ตัวอย่าง)", destination: "ทดสอบ เส้นทาง ข (ตัวอย่าง)", originSiteId: null, destinationSiteId: null, regionId: null, province: null, district: null, note: null, ...o });
const ok = <T extends object>(r: T) => {
  expect(r).toHaveProperty("ok", true);
  return r as Extract<T, { ok: true }>;
};

afterAll(() => db.$disconnect());

describe.skipIf(!reachable)("bandwidth save (integration)", () => {
  it("กำหนด port: ระบบงาน กฟภ. / คู่สัญญา+สัญญา, ตรวจคู่สัญญาต้องตรงกับสัญญา", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const { id } = ok(await createDeviceTx(tx, device(f.site.id), "test-tech"));
      ok(await setPortTx(tx, id, 7, port(), "test-tech"));
      const contractPort = port({ ownerType: "CUSTOMER", ownerName: null, ownerCustomerId: f.customer.id, contractId: f.contract.id, serviceType: "L2VPN_P2P" });
      ok(await setPortTx(tx, id, 3, contractPort, "test-tech"));
      ok(await setPortTx(tx, id, 4, contractPort, "test-tech"));

      expect(await setPortTx(tx, id, 5, { ...contractPort, ownerCustomerId: f.other.id }, "test-tech")).toHaveProperty("errors.contractId");
      expect(await setPortTx(tx, id, 17, port(), "test-tech")).toHaveProperty("message");

      // port เก่าที่มีข้อความวงจรเดิม → ผู้ใช้บันทึกใหม่ = ล้าง lineOrigin/lineDestination (กัน backfill ผูกซ้ำตามข้อความเก่า)
      await tx.bandwidthPort.create({ data: { deviceId: id, portNo: 9, ownerType: "OTHER", ownerName: "เก่า", contractId: f.contract.id, lineOrigin: "สนญ.", lineDestination: "บุรีรัมย์ 2", updatedBy: "test" } });
      ok(await setPortTx(tx, id, 9, port({ ownerName: "ใหม่" }), "test-tech"));
      expect(await tx.bandwidthPort.findFirstOrThrow({ where: { deviceId: id, portNo: 9 }, select: { ownerName: true, lineOrigin: true, lineDestination: true } })).toEqual({ ownerName: "ใหม่", lineOrigin: null, lineDestination: null });
      await tx.bandwidthPort.delete({ where: { deviceId_portNo: { deviceId: id, portNo: 9 } } });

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

  it("ลบสัญญา → port ตัดสัญญา/วงจรแบบเดิม (lineOrigin) ออก; ลบคู่สัญญา → port กลับเป็นว่าง", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const { id } = ok(await createDeviceTx(tx, device(f.site.id), "test-tech"));
      // port เก่าที่ยังมีข้อความวงจรแบบเดิม (โค้ดใหม่ไม่เขียนคอลัมน์นี้ จึงสร้างตรง ๆ)
      await tx.bandwidthPort.create({ data: { deviceId: id, portNo: 1, ownerType: "CUSTOMER", ownerCustomerId: f.customer.id, contractId: f.contract.id, lineOrigin: "สนญ.", updatedBy: "test" } });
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

describe.skipIf(!reachable)("bandwidth route save (integration)", () => {
  it("สร้างเส้นทาง key ซ้ำกับที่มีอยู่ → error ไม่สร้างซ้ำ", async () => {
    await rolledBack(async (tx) => {
      const { id } = ok(await createRouteTx(tx, route(), "test-tech"));
      const before = await tx.bandwidthRoute.count();
      // กลับทิศ + ต่างช่องว่าง/ตัวพิมพ์ = key เดียวกัน
      const r = await createRouteTx(tx, route({ origin: " ทดสอบ เส้นทาง  ข (ตัวอย่าง)", destination: "ทดสอบ เส้นทาง ก (ตัวอย่าง)" }), "test-tech");
      expect(r).toHaveProperty("errors.origin");
      expect(await tx.bandwidthRoute.count()).toBe(before);
      expect(await tx.bandwidthRoute.findUniqueOrThrow({ where: { id } })).toMatchObject({ deletedAt: null });
    });
  });

  it("แก้ชื่อให้ key ชนเส้นทางอื่น → error", async () => {
    await rolledBack(async (tx) => {
      const a = ok(await createRouteTx(tx, route(), "test-tech")).id;
      const b = ok(await createRouteTx(tx, route({ origin: "ทดสอบ เส้นทาง ค (ตัวอย่าง)", destination: null }), "test-tech")).id;
      expect(await updateRouteTx(tx, b, route({ origin: "ทดสอบ เส้นทาง ข (ตัวอย่าง)", destination: "ทดสอบ เส้นทาง ก (ตัวอย่าง)" }))).toHaveProperty("errors.origin");
      expect((await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: b } })).origin).toBe("ทดสอบ เส้นทาง ค (ตัวอย่าง)");
      // key ของตัวเองไม่นับชน + แก้ฟิลด์อื่นได้
      ok(await updateRouteTx(tx, a, route({ note: "แก้หมายเหตุ", province: "บุรีรัมย์" })));
      expect(await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: a } })).toMatchObject({ note: "แก้หมายเหตุ", province: "บุรีรัมย์" });
      expect(await updateRouteTx(tx, "ไม่มี-id", route())).toHaveProperty("message");
    });
  });

  it("สร้างแล้วเส้นทางที่ซ่อนอยู่ key เดียวกันถูกนำกลับมา (deletedAt = null)", async () => {
    await rolledBack(async (tx) => {
      const hidden = await tx.bandwidthRoute.create({ data: { origin: "ทดสอบ เส้นทาง ข (ตัวอย่าง)", destination: "ทดสอบ เส้นทาง ก (ตัวอย่าง)", deletedAt: new Date() } });
      const r = ok(await createRouteTx(tx, route({ note: "ใหม่" }), "test-tech"));
      expect(r.id).toBe(hidden.id);
      expect(await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: hidden.id } })).toMatchObject({ deletedAt: null, origin: "ทดสอบ เส้นทาง ก (ตัวอย่าง)", note: "ใหม่" });
    });
  });

  it("ลบเส้นทางที่ไม่มีอ้างอิง = ลบจริง (hidden: false)", async () => {
    await rolledBack(async (tx) => {
      const { id } = ok(await createRouteTx(tx, route(), "test-tech"));
      expect(ok(await deleteRouteTx(tx, id)).hidden).toBe(false);
      expect(await tx.bandwidthRoute.count({ where: { id } })).toBe(0);
      expect(await deleteRouteTx(tx, id)).toHaveProperty("message");
    });
  });

  it("ลบเส้นทางที่มีรายการสัญญาหรือ port อ้าง = ซ่อน (hidden: true)", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const withLine = ok(await createRouteTx(tx, route(), "test-tech")).id;
      const line = await tx.serviceLineItem.findFirstOrThrow({ where: { phase: { revision: { contractId: f.contract.id } } }, select: { id: true } });
      await tx.serviceLineItem.update({ where: { id: line.id }, data: { bandwidthRouteId: withLine } });
      const a = ok(await deleteRouteTx(tx, withLine));
      expect(a.hidden).toBe(true);
      expect((await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: withLine } })).deletedAt).not.toBeNull();

      const withPort = ok(await createRouteTx(tx, route({ origin: "ทดสอบ เส้นทาง ค (ตัวอย่าง)", destination: null }), "test-tech")).id;
      const dev = ok(await createDeviceTx(tx, device(f.site.id), "test-tech")).id;
      await tx.bandwidthPort.create({ data: { deviceId: dev, portNo: 1, ownerType: "PEA", ownerName: "INMS", routeId: withPort, updatedBy: "test" } });
      expect(ok(await deleteRouteTx(tx, withPort)).hidden).toBe(true);
      expect(await tx.bandwidthRoute.count({ where: { id: withPort } })).toBe(1);
    });
  });

  it("ผูกสถานที่/เขตที่ไม่มีอยู่ → error", async () => {
    await rolledBack(async (tx) => {
      expect(await createRouteTx(tx, route({ originSiteId: "ไม่มี-site" }), "test-tech")).toHaveProperty("errors.originSiteId");
      expect(await createRouteTx(tx, route({ destinationSiteId: "ไม่มี-site" }), "test-tech")).toHaveProperty("errors.destinationSiteId");
      expect(await createRouteTx(tx, route({ regionId: "ไม่มี-region" }), "test-tech")).toHaveProperty("errors.regionId");
      const f = await fixture(tx);
      const { id } = ok(await createRouteTx(tx, route({ originSiteId: f.site.id }), "test-tech"));
      expect(await updateRouteTx(tx, id, route({ originSiteId: f.site.id, destinationSiteId: "ไม่มี-site" }))).toHaveProperty("errors.destinationSiteId");
    });
  });
});

describe.skipIf(!reachable)("bandwidth port ผูกเส้นทาง (integration)", () => {
  /** สัญญา fixture + เส้นทางที่รายการ BANDWIDTH ของสัญญาชี้อยู่ */
  async function withRoute(tx: TX) {
    const f = await fixture(tx);
    const routeId = ok(await createRouteTx(tx, route(), "test-tech")).id;
    const line = await tx.serviceLineItem.findFirstOrThrow({ where: { phase: { revision: { contractId: f.contract.id } } }, orderBy: { lineNo: "asc" }, select: { id: true } });
    await tx.serviceLineItem.update({ where: { id: line.id }, data: { bandwidthRouteId: routeId } });
    const dev = ok(await createDeviceTx(tx, device(f.site.id), "test-tech")).id;
    return { ...f, routeId, dev };
  }

  it("setPort ปฏิเสธเส้นทางที่ไม่มี/ถูกซ่อน", async () => {
    await rolledBack(async (tx) => {
      const f = await withRoute(tx);
      expect(await setPortTx(tx, f.dev, 1, port({ routeId: "ไม่มี-route" }), "test-tech")).toHaveProperty("errors.routeId");
      ok(await setPortTx(tx, f.dev, 1, port({ routeId: f.routeId }), "test-tech"));
      await tx.bandwidthRoute.update({ where: { id: f.routeId }, data: { deletedAt: new Date() } });
      expect(await setPortTx(tx, f.dev, 2, port({ routeId: f.routeId }), "test-tech")).toHaveProperty("errors.routeId");
    });
  });

  it("setPort ปฏิเสธสัญญาที่ไม่มีรายการชี้เส้นทางนี้", async () => {
    await rolledBack(async (tx) => {
      const f = await withRoute(tx);
      const cust = { ownerType: "CUSTOMER" as const, ownerName: null, ownerCustomerId: f.customer.id };
      ok(await setPortTx(tx, f.dev, 1, port({ ...cust, contractId: f.contract.id, routeId: f.routeId }), "test-tech"));
      const stray = ok(await createRouteTx(tx, route({ origin: "ทดสอบ เส้นทาง ค (ตัวอย่าง)", destination: null }), "test-tech")).id;
      expect(await setPortTx(tx, f.dev, 2, port({ ...cust, contractId: f.contract.id, routeId: stray }), "test-tech")).toHaveProperty("errors.contractId");
      // เฉพาะฉบับล่าสุด: ฉบับใหม่ไม่มีรายการชี้เส้นทางนี้ → ปฏิเสธ
      const rev1 = await tx.contractRevision.create({ data: { contractId: f.contract.id, revisionNo: 1, revisionType: "AMENDMENT" } });
      await tx.revisionPhase.create({ data: { revisionId: rev1.id, phaseNo: 1, monthlyTotal: "0" } });
      expect(await setPortTx(tx, f.dev, 3, port({ ...cust, contractId: f.contract.id, routeId: f.routeId }), "test-tech")).toHaveProperty("errors.contractId");
    });
  });

  it("setPort ปฏิเสธ ownerCustomerId ที่ไม่ใช่คู่สัญญาของสัญญา", async () => {
    await rolledBack(async (tx) => {
      const f = await withRoute(tx);
      const r = await setPortTx(tx, f.dev, 1, port({ ownerType: "CUSTOMER", ownerName: null, ownerCustomerId: f.other.id, contractId: f.contract.id, routeId: f.routeId }), "test-tech");
      expect(r).toHaveProperty("errors.contractId");
    });
  });

  it("port ของ กฟภ. ผูกเส้นทางได้โดยไม่มีสัญญา", async () => {
    await rolledBack(async (tx) => {
      const f = await withRoute(tx);
      ok(await setPortTx(tx, f.dev, 1, port({ routeId: f.routeId }), "test-tech"));
      // คู่สัญญาไม่มีสัญญาก็ผูกเส้นทางได้
      ok(await setPortTx(tx, f.dev, 2, port({ ownerType: "CUSTOMER", ownerName: null, ownerCustomerId: f.customer.id, routeId: f.routeId }), "test-tech"));
      expect(await tx.bandwidthPort.count({ where: { deviceId: f.dev, routeId: f.routeId, contractId: null } })).toBe(2);
    });
  });

  it("ลบสัญญา → port ล้าง contractId แต่คง routeId", async () => {
    await rolledBack(async (tx) => {
      const f = await withRoute(tx);
      ok(await setPortTx(tx, f.dev, 1, port({ ownerType: "CUSTOMER", ownerName: null, ownerCustomerId: f.customer.id, contractId: f.contract.id, routeId: f.routeId }), "test-tech"));
      await deleteContractsTx(tx, [f.contract.id]);
      expect(await tx.bandwidthPort.findFirstOrThrow({ where: { deviceId: f.dev, portNo: 1 }, select: { ownerCustomerId: true, contractId: true, routeId: true } })).toEqual({ ownerCustomerId: f.customer.id, contractId: null, routeId: f.routeId });
    });
  });

  it("ลบคู่สัญญา → port ของคู่สัญญานั้นถูกลบ (ตามเดิม)", async () => {
    await rolledBack(async (tx) => {
      const f = await withRoute(tx);
      ok(await setPortTx(tx, f.dev, 1, port({ ownerType: "CUSTOMER", ownerName: null, ownerCustomerId: f.customer.id, contractId: f.contract.id, routeId: f.routeId }), "test-tech"));
      ok(await setPortTx(tx, f.dev, 2, port({ routeId: f.routeId }), "test-tech"));
      await deleteContractsTx(tx, [f.contract.id], f.customer.id);
      expect((await tx.bandwidthPort.findMany({ where: { deviceId: f.dev }, select: { portNo: true } })).map((p) => p.portNo)).toEqual([2]);
    });
  });
});

describe.skipIf(!reachable)("saveRoutePortTx (integration)", () => {
  async function two(tx: TX) {
    const f = await fixture(tx);
    const a = ok(await createRouteTx(tx, route(), "test-tech")).id;
    const b = ok(await createRouteTx(tx, route({ origin: "ทดสอบ เส้นทาง ค (ตัวอย่าง)", destination: null }), "test-tech")).id;
    const dev = ok(await createDeviceTx(tx, device(f.site.id), "test-tech")).id;
    return { a, b, dev };
  }

  it("กำหนด port ด้วย new:<siteId> → สร้าง Access Switch 48 port ที่ปลายเส้นทางให้ แล้วกำหนด port; ครั้งต่อไปใช้ตัวเดิม", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const r = ok(await createRouteTx(tx, route({ originSiteId: f.site.id, destination: null }), "t"));
      ok(await saveRoutePortTx(tx, r.id, true, `new:${f.site.id}`, 5, port({ routeId: r.id }), "t"));
      const devs = await tx.bandwidthDevice.findMany({ where: { siteId: f.site.id } });
      expect(devs).toHaveLength(1);
      expect(devs[0]).toMatchObject({ kind: "ACCESS_SWITCH", portCount: 48, standard: true });
      expect((await tx.bandwidthPort.findFirstOrThrow({ where: { deviceId: devs[0].id, portNo: 5 } })).routeId).toBe(r.id);
      ok(await saveRoutePortTx(tx, r.id, true, `new:${f.site.id}`, 6, port({ routeId: r.id }), "t"));
      expect(await tx.bandwidthDevice.count({ where: { siteId: f.site.id } })).toBe(1);
    });
  });

  it("ensureRouteDevice: สถานที่ที่ไม่ใช่ปลายเส้นทาง/เส้นทางที่ซ่อน = error ไม่สร้างอุปกรณ์", async () => {
    await rolledBack(async (tx) => {
      const f = await fixture(tx);
      const elsewhere = await tx.site.create({ data: { name: "สฟฟ.อื่น (ตัวอย่าง)", nameKey: `test-bw-x-${Date.now()}` } });
      const r = ok(await createRouteTx(tx, route({ originSiteId: f.site.id, destination: null }), "t"));
      expect(await ensureRouteDeviceTx(tx, r.id, elsewhere.id, "t")).toHaveProperty("errors.deviceId");
      await tx.bandwidthRoute.update({ where: { id: r.id }, data: { deletedAt: new Date() } });
      expect(await ensureRouteDeviceTx(tx, r.id, f.site.id, "t")).toHaveProperty("errors.routeId");
      expect(await tx.bandwidthDevice.count({ where: { siteId: { in: [f.site.id, elsewhere.id] } } })).toBe(0);
    });
  });

  it("เพิ่มใหม่ (isNew) ห้ามทับ port ที่มีผู้ใช้แล้ว", async () => {
    await rolledBack(async (tx) => {
      const f = await two(tx);
      ok(await saveRoutePortTx(tx, f.a, true, f.dev, 1, port({ routeId: f.a }), "t"));
      expect(await saveRoutePortTx(tx, f.a, true, f.dev, 1, port({ routeId: f.a }), "t")).toHaveProperty("errors.portNo");
    });
  });

  it("แก้ไข (isNew=false) ต้องเป็น port ของเส้นทางนี้ — ของเส้นทางอื่น/ไม่มีเส้นทาง/ว่าง = error portNo ไม่แก้", async () => {
    await rolledBack(async (tx) => {
      const f = await two(tx);
      await tx.bandwidthPort.create({ data: { deviceId: f.dev, portNo: 1, ownerType: "PEA", ownerName: "เดิม", routeId: f.b, updatedBy: "x" } });
      await tx.bandwidthPort.create({ data: { deviceId: f.dev, portNo: 2, ownerType: "PEA", ownerName: "เดิม", updatedBy: "x" } }); // ยังไม่ผูกเส้นทาง
      ok(await saveRoutePortTx(tx, f.a, true, f.dev, 3, port({ routeId: f.a }), "t"));
      for (const portNo of [1, 2, 9]) expect(await saveRoutePortTx(tx, f.a, false, f.dev, portNo, port({ routeId: f.a, ownerName: "ใหม่" }), "t")).toHaveProperty("errors.portNo");
      expect((await tx.bandwidthPort.findMany({ where: { deviceId: f.dev, ownerName: "ใหม่" } })).length).toBe(0);
      ok(await saveRoutePortTx(tx, f.a, false, f.dev, 3, port({ routeId: f.a, ownerName: "ใหม่" }), "t"));
      expect((await tx.bandwidthPort.findFirstOrThrow({ where: { deviceId: f.dev, portNo: 3 } })).ownerName).toBe("ใหม่");
    });
  });

  it("ชำรุด/จอง: ตั้งบน port ว่างได้; ปลดชำรุดจากเส้นทางอื่นได้; port ใช้งานของเส้นทางอื่นยังแก้ไม่ได้", async () => {
    await rolledBack(async (tx) => {
      const f = await two(tx);
      const bad = { ownerType: null, ownerName: null } as const;
      ok(await saveRoutePortTx(tx, f.a, true, f.dev, 1, port({ ...bad, status: "FAULTY", note: "เสีย" }), "t"));
      ok(await saveRoutePortTx(tx, f.a, true, f.dev, 2, port({ ...bad, status: "RESERVED", routeId: f.a, note: "จองให้ ก." }), "t"));
      const rows = await tx.bandwidthPort.findMany({ where: { deviceId: f.dev }, orderBy: { portNo: "asc" } });
      expect(rows.map((r) => [r.portNo, r.status, r.ownerType, r.routeId])).toEqual([[1, "FAULTY", null, null], [2, "RESERVED", null, f.a]]);
      // ปลดชำรุด: เส้นทาง b ตั้งเป็นใช้งานทับ (port ชำรุดไม่ใช่ของใคร) — จองก็ตั้งทับได้
      ok(await saveRoutePortTx(tx, f.b, false, f.dev, 1, port({ routeId: f.b }), "t"));
      expect(await tx.bandwidthPort.findFirstOrThrow({ where: { deviceId: f.dev, portNo: 1 } })).toMatchObject({ status: "IN_USE", ownerType: "PEA", routeId: f.b, note: null });
      // port 1 ตอนนี้ใช้งานของ b → a ตั้งชำรุดทับไม่ได้ และเพิ่มใหม่ก็ไม่ได้
      expect(await saveRoutePortTx(tx, f.a, false, f.dev, 1, port({ ...bad, status: "FAULTY", note: "x" }), "t")).toHaveProperty("errors.portNo");
      expect(await saveRoutePortTx(tx, f.a, true, f.dev, 1, port({ ...bad, status: "FAULTY", note: "x" }), "t")).toHaveProperty("errors.portNo");
    });
  });

  it("เขียนไม่ได้เมื่อเส้นทางถูกซ่อน (ทั้งเพิ่มและแก้)", async () => {
    await rolledBack(async (tx) => {
      const f = await two(tx);
      ok(await saveRoutePortTx(tx, f.a, true, f.dev, 1, port({ routeId: f.a }), "t"));
      await tx.bandwidthRoute.update({ where: { id: f.a }, data: { deletedAt: new Date() } });
      expect(await saveRoutePortTx(tx, f.a, true, f.dev, 2, port({ routeId: f.a }), "t")).toHaveProperty("errors.routeId");
      expect(await saveRoutePortTx(tx, f.a, false, f.dev, 1, port({ routeId: f.a }), "t")).toHaveProperty("errors.routeId");
    });
  });
});
