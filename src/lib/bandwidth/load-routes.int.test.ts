/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 * listRoutes: นับสัญญาที่ไม่ยกเลิก/ฉบับล่าสุดเท่านั้น, ไม่รวมเส้นทางที่ซ่อน, ตัวกรอง q/เขต/สัญญา, นับ port/อุปกรณ์
 * ทุกกรณีกรองด้วย q = TAG เพื่อไม่ให้ข้อมูลจริงในฐาน dev ปนเข้ามา
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { createContractTx, reviseContractTx } from "@/lib/contracts/save";
import { emptyLine, parseHeader, parseRevision, type LineDraft } from "@/lib/contracts/validate";
import { db, type TX } from "@/lib/db";
import { getRoute, listRoutes } from "./load-routes";
import { createRouteTx } from "./save";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const TODAY = "2026-11-10";
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

const TAG = "ทดสอบ LR";
const X1 = `${TAG} ก (ตัวอย่าง)`;
const X2 = `${TAG} ข (ตัวอย่าง)`;
const Y = `${TAG} จุดเดียว (ตัวอย่าง)`;
const Z = `${TAG} ค (ตัวอย่าง)`;
const bw = (o: Partial<LineDraft>): LineDraft => ({ ...emptyLine("BANDWIDTH"), origin: X1, destination: X2, quantity: "100", circuitCount: "1", ...o });
const rev = (type: "ORIGINAL" | "AMENDMENT", start: string, lines: LineDraft[]) => {
  const r = parseRevision({ revisionType: type, signedDate: "01/10/2569", documentRefs: "", note: "", guaranteeAmount: "", phases: [{ effectiveStart: start, effectiveEnd: "30/09/2572", lines }] });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.data;
};
const header = (customerId: string, contractNo: string) => {
  const h = parseHeader({ contractNo, customerId, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
  if (!h.ok) throw new Error("parse failed");
  return h.data;
};
const create = async (tx: TX, customerId: string, contractNo: string, lines: LineDraft[]) => {
  const out = await createContractTx(tx, header(customerId, contractNo), rev("ORIGINAL", "01/10/2569", lines), TODAY);
  if (!("id" in out)) throw new Error(JSON.stringify(out));
  return out.id;
};
const routeInput = (origin: string, destination: string | null, o: Record<string, unknown> = {}) => ({ origin, destination, originSiteId: null, destinationSiteId: null, regionId: null, province: null, district: null, note: null, ...o });

async function rolledBack(fn: (tx: TX, customerId: string) => Promise<void>) {
  const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
  await expect(
    auditedTransaction(kbt, async (tx) => {
      await fn(tx, customer.id);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

describe.skipIf(!reachable)("listRoutes (DB)", () => {
  afterAll(() => db.$disconnect());

  it("listRoutes นับสัญญาที่ไม่ยกเลิก/ฉบับล่าสุดเท่านั้น และไม่รวมเส้นทางที่ซ่อน", async () => {
    await rolledBack(async (tx, customerId) => {
      const k1 = await create(tx, customerId, "บ.9961/2569", [bw({}), bw({ origin: Y, destination: "" })]);
      // ฉบับแก้ไขของ k1 เหลือเส้น X1→X2 เส้นเดียว → จุดเดียว Y ไม่มีสัญญาที่ใช้แล้ว
      expect(await reviseContractTx(tx, k1, rev("AMENDMENT", "01/01/2570", [bw({ quantity: "200" })]), TODAY)).toMatchObject({ revisionNo: 1 });
      await create(tx, customerId, "บ.9962/2569", [bw({ origin: X2, destination: X1 })]); // B→A = เส้นทางเดียวกัน
      const k3 = await create(tx, customerId, "บ.9963/2569", [bw({ origin: Z, destination: "" })]);
      await tx.contract.update({ where: { id: k3 }, data: { status: "CANCELLED" } });
      const hidden = await createRouteTx(tx, routeInput(`${TAG} ซ่อน (ตัวอย่าง)`, null), "t");
      if (!("id" in hidden)) throw new Error("create failed");
      await tx.bandwidthRoute.update({ where: { id: hidden.id }, data: { deletedAt: new Date() } });

      // ค่าเริ่มต้นซ่อนเส้นที่เลิกใช้แล้ว (Y: ฉบับล่าสุดตัดออก, Z: สัญญายกเลิก — เคยมีรายการ แต่ไม่มีสัญญาที่ใช้/port); all: true แสดงครบ
      const manual = await createRouteTx(tx, routeInput(`${TAG} สร้างมือ (ตัวอย่าง)`, null), "t"); // ไม่เคยมีรายการสัญญา = ไม่ใช่เส้นที่เลิกใช้
      if (!("id" in manual)) throw new Error("create failed");
      expect((await listRoutes({ q: TAG }, tx)).map((r) => r.origin)).toEqual([X1, `${TAG} สร้างมือ (ตัวอย่าง)`]);
      const rows = await listRoutes({ q: TAG, all: true }, tx);
      expect(rows.map((r) => r.origin)).toEqual([X1, Z, Y, `${TAG} สร้างมือ (ตัวอย่าง)`]); // เรียงต้นทาง (ก, ค, จ, ส); ไม่มีเส้นที่ซ่อน
      expect(rows.map((r) => r.retired)).toEqual([false, true, true, false]);
      const [x, z, y] = rows;
      expect(x.destination).toBe(X2);
      expect(x.contracts.map((c) => c.contractNo)).toEqual(["บ.9961/2569", "บ.9962/2569"]);
      expect(x.contracts[0]).toHaveProperty("companyName");
      expect(y.destination).toBeNull();
      expect(y.contracts).toEqual([]); // ฉบับล่าสุดไม่มีรายการนี้แล้ว
      expect(z.contracts).toEqual([]); // สัญญายกเลิก
      expect(rows.every((r) => r.portsUsed === 0 && r.devices === 0 && !r.sitesLinked)).toBe(true);
    });
  });

  it("listRoutes นับ port ที่ใช้ อุปกรณ์ที่ปลายที่ผูกสถานที่ และ sitesLinked", async () => {
    await rolledBack(async (tx) => {
      const site = await tx.site.create({ data: { name: `${TAG} สถานที่ (ตัวอย่าง)`, nameKey: `test-lr-${Date.now()}` } });
      for (const name of ["อุปกรณ์ 1", "อุปกรณ์ 2"]) await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ROUTER", name, portCount: 8, createdBy: "t" } });
      const dev = await tx.bandwidthDevice.findFirstOrThrow({ where: { siteId: site.id } });
      const linked = await createRouteTx(tx, routeInput(X1, X2, { originSiteId: site.id, destinationSiteId: site.id }), "t"); // สถานที่เดียวกันสองปลาย → นับอุปกรณ์ครั้งเดียว
      const plain = await createRouteTx(tx, routeInput(Z, null), "t");
      if (!("id" in linked) || !("id" in plain)) throw new Error("create failed");
      for (const portNo of [1, 2]) await tx.bandwidthPort.create({ data: { deviceId: dev.id, portNo, ownerType: "PEA", ownerName: "INMS", routeId: linked.id, updatedBy: "t" } });

      const rows = await listRoutes({ q: TAG }, tx);
      const a = rows.find((r) => r.id === linked.id)!;
      const b = rows.find((r) => r.id === plain.id)!;
      expect(a).toMatchObject({ portsUsed: 2, devices: 2, sitesLinked: true });
      expect(b).toMatchObject({ portsUsed: 0, devices: 0, sitesLinked: false });
      // กรองด้วยสถานที่: เส้นทางที่ต้นทางหรือปลายทางผูกสถานที่นี้เท่านั้น
      expect((await listRoutes({ q: TAG, siteId: site.id }, tx)).map((r) => r.id)).toEqual([linked.id]);
      // เส้นที่เลิกใช้แล้ว (เคยมีรายการสัญญาแต่ไม่มีสัญญา/port) ถูกซ่อนในหน้าจุดเช่นกัน เว้นแต่ all
      const k = await create(tx, (await tx.customer.findFirstOrThrow({ select: { id: true } })).id, "บ.9956/2569", [bw({ origin: Y, destination: "" })]);
      const old = (await listRoutes({ q: Y, all: true }, tx))[0];
      await tx.bandwidthRoute.update({ where: { id: old.id }, data: { originSiteId: site.id } });
      await tx.contract.update({ where: { id: k }, data: { status: "CANCELLED" } });
      expect((await listRoutes({ q: TAG, siteId: site.id }, tx)).map((r) => r.id)).toEqual([linked.id]);
      expect((await listRoutes({ q: TAG, siteId: site.id, all: true }, tx)).map((r) => r.id).sort()).toEqual([linked.id, old.id].sort());
    });
  });

  it("listRoutes กรองด้วย q (ต้นทาง/ปลายทาง/เลขสัญญา/ชื่อบริษัท) เขต และ contract", async () => {
    await rolledBack(async (tx, customerId) => {
      const company = (await tx.customer.findUniqueOrThrow({ where: { id: customerId }, select: { companyName: true } })).companyName;
      const region = await tx.region.findFirstOrThrow({ orderBy: { sortOrder: "asc" } });
      const k1 = await create(tx, customerId, "บ.9961/2569", [bw({})]);
      await create(tx, customerId, "บ.9962/2569", [bw({ origin: Z, destination: "" })]);
      const reg = await createRouteTx(tx, routeInput(`${TAG} เขต (ตัวอย่าง)`, null, { regionId: region.id }), "t");
      if (!("id" in reg)) throw new Error("create failed");

      const origins = async (q: Parameters<typeof listRoutes>[0]) => (await listRoutes(q, tx)).map((r) => r.origin);
      expect(await origins({ q: TAG })).toHaveLength(3);
      expect(await origins({ q: X2.toUpperCase() })).toEqual([X1]); // ปลายทาง (ไม่สนตัวพิมพ์)
      expect(await origins({ q: Z })).toEqual([Z]); // ต้นทาง
      expect(await origins({ q: "บ.9961/2569" })).toEqual([X1]); // เลขสัญญา
      expect(await origins({ q: company })).toEqual(expect.arrayContaining([X1, Z])); // ชื่อบริษัท
      expect(await origins({ q: TAG, region: region.code })).toEqual([`${TAG} เขต (ตัวอย่าง)`]);
      expect(await origins({ q: TAG, contract: k1 })).toEqual([X1]);
      expect(await origins({ q: "ไม่มีทางตรงกับอะไร-xyz" })).toEqual([]);
    });
  });
});

describe.skipIf(!reachable)("getRoute (DB)", () => {
  it("getRoute คืนสัญญาที่ใช้ร่วม (sharedWith) และ port ของเส้นทางนี้เท่านั้น", async () => {
    await rolledBack(async (tx, customerId) => {
      const c1 = await tx.customer.findUniqueOrThrow({ where: { id: customerId }, select: { companyName: true } });
      const c2 = await tx.customer.create({ data: { companyName: `${TAG} บริษัท ข (ตัวอย่าง)` } });
      const k1 = await create(tx, customerId, "บ.9951/2569", [bw({})]);
      await create(tx, c2.id, "บ.9952/2569", [bw({ origin: X2, destination: X1 })]); // B→A = เส้นทางเดียวกัน
      const k3 = await create(tx, c2.id, "บ.9953/2569", [bw({})]);
      await tx.contract.update({ where: { id: k3 }, data: { status: "CANCELLED" } }); // ยกเลิก → ไม่แสดง
      const other = await create(tx, customerId, "บ.9954/2569", [bw({ origin: Z, destination: "" })]);
      const mine = (await listRoutes({ q: "บ.9951/2569" }, tx))[0];
      const strayRoute = (await listRoutes({ q: "บ.9954/2569" }, tx))[0];
      expect(other).toBeTruthy();

      const site = await tx.site.create({ data: { name: `${TAG} สถานที่ (ตัวอย่าง)`, nameKey: `test-gr-${Date.now()}` } });
      await tx.bandwidthRoute.update({ where: { id: mine.id }, data: { originSiteId: site.id } });
      const dev = await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ACCESS_SWITCH", name: "SW ทดสอบ", portCount: 48, createdBy: "t" } });
      await tx.bandwidthPort.create({ data: { deviceId: dev.id, portNo: 3, ownerType: "CUSTOMER", ownerCustomerId: customerId, contractId: k1, routeId: mine.id, serviceType: "L2VPN_P2P", updatedBy: "t" } });
      await tx.bandwidthPort.create({ data: { deviceId: dev.id, portNo: 4, ownerType: "PEA", ownerName: "INMS", routeId: mine.id, updatedBy: "t" } });
      await tx.bandwidthPort.create({ data: { deviceId: dev.id, portNo: 5, ownerType: "PEA", ownerName: "INMS", routeId: strayRoute.id, updatedBy: "t" } });

      const r = await getRoute(mine.id, tx);
      expect(r).toMatchObject({ id: mine.id, origin: X1, destination: X2, hidden: false, referenced: true, originSite: { id: site.id, name: `${TAG} สถานที่ (ตัวอย่าง)` }, destinationSite: null });
      expect(r!.ends).toEqual([
        { role: "ต้นทาง", name: `${TAG} สถานที่ (ตัวอย่าง)`, siteId: site.id },
        { role: "ปลายทาง", name: X2, siteId: null },
      ]);
      expect(r!.contracts.map((c) => c.contractNo)).toEqual(["บ.9951/2569", "บ.9952/2569"]);
      const [a, b] = r!.contracts;
      expect(a).toMatchObject({ id: k1, companyName: c1.companyName, revisionNo: 0, mbps: "100", circuitCount: 1, sharedWith: [c2.companyName] });
      expect(a.monthly).toMatch(/^\d+\.\d{2}$/);
      expect(b.sharedWith).toEqual([c1.companyName]);
      expect(a.startDate).toBeTruthy();
      expect(r!.ports.map((p) => [p.deviceName, p.portNo, p.contractId, p.ownerType])).toEqual([
        ["SW ทดสอบ", 3, k1, "CUSTOMER"],
        ["SW ทดสอบ", 4, null, "PEA"],
      ]);
      expect(r!.ports[0]).toMatchObject({ deviceId: dev.id, siteName: `${TAG} สถานที่ (ตัวอย่าง)`, portCount: 48, serviceType: "L2VPN_P2P", owner: c1.companyName, contractNo: "บ.9951/2569" });
      expect(r!.ports[1].owner).toBe("INMS");
    });
  });

  it("getRoute คืนเส้นทางที่ซ่อนพร้อม hidden: true, id ที่ไม่มี = null, เส้นที่ไม่มีอ้างอิง referenced: false", async () => {
    await rolledBack(async (tx, customerId) => {
      expect(await getRoute("ไม่มี-id", tx)).toBeNull();
      const plain = await createRouteTx(tx, routeInput(`${TAG} ว่าง (ตัวอย่าง)`, null), "t");
      if (!("id" in plain)) throw new Error("create failed");
      expect(await getRoute(plain.id, tx)).toMatchObject({ hidden: false, referenced: false, contracts: [], ports: [], ends: [{ role: "ต้นทาง", siteId: null }] });

      const k = await create(tx, customerId, "บ.9955/2569", [bw({})]);
      const route = (await listRoutes({ q: "บ.9955/2569" }, tx))[0];
      await tx.bandwidthRoute.update({ where: { id: route.id }, data: { deletedAt: new Date() } });
      const r = await getRoute(route.id, tx);
      expect(r).toMatchObject({ hidden: true, referenced: true });
      expect(r!.contracts.map((c) => c.id)).toEqual([k]);
    });
  });
});
