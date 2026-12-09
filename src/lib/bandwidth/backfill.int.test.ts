/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 * backfill เส้นทาง Bandwidth จากรายการเดิม: สร้างหนึ่งเส้นต่อ key, ย้าย port, รันซ้ำได้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { createContractTx, reviseContractTx } from "@/lib/contracts/save";
import { emptyLine, parseHeader, parseRevision, type LineDraft } from "@/lib/contracts/validate";
import { db, type TX } from "@/lib/db";
import { siteKey } from "@/lib/sites/validate";
import { backfillBandwidthRoutesTx } from "./backfill";
import { setPortTx } from "./save";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const TODAY = "2026-11-10";
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

const bw = (o: Partial<LineDraft>): LineDraft => ({ ...emptyLine("BANDWIDTH"), origin: "ทดสอบ BW ก (ตัวอย่าง)", destination: "ทดสอบ BW ข (ตัวอย่าง)", quantity: "100", circuitCount: "1", ...o });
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

/** สร้างสัญญา (ฉบับแรก) แล้วเคลียร์ bandwidthRouteId (และเส้นทางที่การบันทึกสัญญาสร้างให้) ให้เหมือนข้อมูลก่อน migrate */
async function create(tx: TX, customerId: string, contractNo: string, lines: LineDraft[]) {
  const out = await createContractTx(tx, header(customerId, contractNo), rev("ORIGINAL", "01/10/2569", lines), TODAY);
  if (!("id" in out)) throw new Error(JSON.stringify(out));
  return out.id;
}
async function clearRoutes(tx: TX, ...contractIds: string[]) {
  await tx.serviceLineItem.updateMany({ where: { serviceType: "BANDWIDTH", phase: { revision: { contractId: { in: contractIds } } } }, data: { bandwidthRouteId: null } });
  await tx.bandwidthRoute.deleteMany({ where: { note: { startsWith: "สร้างจากสัญญา บ.99" }, lineItems: { none: {} }, ports: { none: {} } } });
}
const linesOf = (tx: TX, contractId: string) => tx.serviceLineItem.findMany({ where: { phase: { revision: { contractId } } }, orderBy: [{ phase: { revision: { revisionNo: "asc" } } }, { lineNo: "asc" }] });

/** backfill ข้อมูลจริงที่มีอยู่ก่อน (ใน tx ที่ rollback) เพื่อให้ตัวเลขของกรณีทดสอบนับเฉพาะที่สร้างเอง */
async function rolledBack(fn: (tx: TX, customerId: string) => Promise<void>) {
  const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
  await expect(
    auditedTransaction(kbt, async (tx) => {
      await backfillBandwidthRoutesTx(tx);
      await fn(tx, customer.id);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

describe.skipIf(!reachable)("backfill เส้นทาง Bandwidth (DB)", () => {
  afterAll(() => db.$disconnect());

  it("สร้างเส้นทางหนึ่งเส้นต่อ key ที่ไม่ซ้ำ และผูก bandwidthRouteId ให้ทุกรายการ", async () => {
    await rolledBack(async (tx, customerId) => {
      const a = await create(tx, customerId, "บ.9974/2569", [bw({})]);
      const b = await create(tx, customerId, "บ.9975/2569", [bw({ origin: "ทดสอบ BW ข (ตัวอย่าง)", destination: "ทดสอบ BW ก (ตัวอย่าง)" }), bw({ origin: "ทดสอบ BW จุดเดียว (ตัวอย่าง)", destination: "" })]);
      await clearRoutes(tx, a, b);
      const before = await tx.bandwidthRoute.count();
      const r = await backfillBandwidthRoutesTx(tx);
      expect(r).toMatchObject({ routes: 2, lines: 3, unmatchedPorts: 0 });
      expect(await tx.bandwidthRoute.count()).toBe(before + 2);
      const [la] = await linesOf(tx, a);
      const [lb1, lb2] = await linesOf(tx, b);
      expect(la.bandwidthRouteId).not.toBeNull();
      expect(lb1.bandwidthRouteId).toBe(la.bandwidthRouteId); // A→B กับ B→A = เส้นเดียว
      expect(lb2.bandwidthRouteId).not.toBe(la.bandwidthRouteId);
    });
  });

  it("ย้าย port ด้วย contractId + key ไม่สนทิศทาง และ port ที่จับไม่ได้คง routeId = null", async () => {
    await rolledBack(async (tx, customerId) => {
      const base = await backfillBandwidthRoutesTx(tx); // ข้อมูลจริงในฐาน dev ถูกจัดให้เสร็จก่อน → วัดเฉพาะส่วนต่างของข้อมูลทดสอบ
      const a = await create(tx, customerId, "บ.9974/2569", [bw({})]);
      const other = await create(tx, customerId, "บ.9975/2569", [bw({ origin: "ทดสอบ BW อื่น (ตัวอย่าง)", destination: "" })]);
      await clearRoutes(tx, a, other);
      const site = await tx.site.findFirstOrThrow({ select: { id: true } });
      const dev = await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ROUTER", name: "อุปกรณ์ทดสอบ (ตัวอย่าง)", portCount: 8, createdBy: "test" } });
      const port = (portNo: number, contractId: string | null, lineOrigin: string | null, lineDestination: string | null) =>
        tx.bandwidthPort.create({ data: { deviceId: dev.id, portNo, ownerType: "OTHER", ownerName: "ทดสอบ", contractId, lineOrigin, lineDestination, updatedBy: "test" } });
      const reversed = await port(1, a, " ทดสอบ bw ข (ตัวอย่าง) ", "ทดสอบ BW ก (ตัวอย่าง)"); // กลับทิศ + ต่างช่องว่าง/ตัวพิมพ์
      const wrongContract = await port(2, a, "ทดสอบ BW อื่น (ตัวอย่าง)", null); // key มีแต่ไม่ใช่เส้นของสัญญา a
      const noContract = await port(3, null, "ทดสอบ BW ก (ตัวอย่าง)", "ทดสอบ BW ข (ตัวอย่าง)");
      const unknown = await port(4, other, "ไม่มีเส้นนี้ (ตัวอย่าง)", null);

      const r = await backfillBandwidthRoutesTx(tx);
      expect(r.ports).toBe(1);
      expect(r.unmatchedPorts - base.unmatchedPorts).toBe(2); // wrongContract + unknown (noContract ไม่มี contractId = ไม่เข้าข่ายย้าย)
      const la = (await linesOf(tx, a))[0];
      const get = (id: string) => tx.bandwidthPort.findUniqueOrThrow({ where: { id } });
      expect((await get(reversed.id)).routeId).toBe(la.bandwidthRouteId);
      expect((await get(wrongContract.id)).routeId).toBeNull();
      expect((await get(noContract.id)).routeId).toBeNull();
      expect((await get(unknown.id)).routeId).toBeNull();
    });
  });

  it("port เก่าที่ผู้ใช้บันทึกใหม่ (ไม่ผูกเส้นทาง) แล้ว backfill ซ้ำ ต้องไม่ถูกผูกกลับตามข้อความเก่า", async () => {
    await rolledBack(async (tx, customerId) => {
      const a = await create(tx, customerId, "บ.9974/2569", [bw({})]);
      await clearRoutes(tx, a);
      const site = await tx.site.findFirstOrThrow({ select: { id: true } });
      const dev = await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ROUTER", name: "อุปกรณ์ทดสอบ (ตัวอย่าง)", portCount: 8, createdBy: "test" } });
      const p = await tx.bandwidthPort.create({ data: { deviceId: dev.id, portNo: 1, ownerType: "CUSTOMER", ownerCustomerId: customerId, contractId: a, lineOrigin: "ทดสอบ BW ก (ตัวอย่าง)", lineDestination: "ทดสอบ BW ข (ตัวอย่าง)", updatedBy: "test" } });
      // ผู้ใช้เปิด port นี้แล้วเลือก "ไม่ผูก" บันทึก
      expect(await setPortTx(tx, dev.id, 1, { status: "IN_USE", ownerType: "CUSTOMER", ownerCustomerId: customerId, ownerName: null, contractId: a, routeId: null, serviceType: null, serviceTypeOther: null, note: null }, "test")).toEqual({ ok: true });
      expect((await backfillBandwidthRoutesTx(tx)).ports).toBe(0);
      expect((await tx.bandwidthPort.findUniqueOrThrow({ where: { id: p.id } })).routeId).toBeNull();
    });
  });

  it("รันซ้ำไม่สร้างเส้นทางหรือเปลี่ยนผลเพิ่ม", async () => {
    await rolledBack(async (tx, customerId) => {
      const a = await create(tx, customerId, "บ.9974/2569", [bw({})]);
      await clearRoutes(tx, a);
      const first = await backfillBandwidthRoutesTx(tx);
      expect(first).toMatchObject({ routes: 1, lines: 1 });
      const routes = await tx.bandwidthRoute.count();
      expect(await backfillBandwidthRoutesTx(tx)).toEqual({ routes: 0, lines: 0, ports: 0, unmatchedPorts: first.unmatchedPorts });
      expect(await tx.bandwidthRoute.count()).toBe(routes);
    });
  });

  it("ใช้เส้นทางเดิมที่ key ตรง (ไม่ซ้ำ) และกู้เส้นที่ซ่อนอยู่กลับมา", async () => {
    await rolledBack(async (tx, customerId) => {
      const live = await tx.bandwidthRoute.create({ data: { origin: "ทดสอบ BW ก (ตัวอย่าง)", destination: "ทดสอบ BW ข (ตัวอย่าง)" } });
      const hidden = await tx.bandwidthRoute.create({ data: { origin: "ทดสอบ BW ซ่อน (ตัวอย่าง)", destination: null, deletedAt: new Date() } });
      const a = await create(tx, customerId, "บ.9974/2569", [bw({ origin: "ทดสอบ BW ข (ตัวอย่าง)", destination: "ทดสอบ BW ก (ตัวอย่าง)" }), bw({ origin: "ทดสอบ BW ซ่อน (ตัวอย่าง)", destination: "" })]);
      await clearRoutes(tx, a);
      await tx.bandwidthRoute.update({ where: { id: hidden.id }, data: { deletedAt: new Date() } }); // การบันทึกสัญญากู้เส้นที่ซ่อนไปแล้ว — ซ่อนกลับให้เหมือนก่อน migrate
      const r = await backfillBandwidthRoutesTx(tx);
      expect(r).toMatchObject({ routes: 0, lines: 2 });
      const [l1, l2] = await linesOf(tx, a);
      expect(l1.bandwidthRouteId).toBe(live.id);
      expect(l2.bandwidthRouteId).toBe(hidden.id);
      expect((await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: hidden.id } })).deletedAt).toBeNull();
    });
  });

  it("ใช้ชื่อของรายการที่เก่าสุด ผูกสถานที่ด้วย siteKey และเขตจากสัญญา", async () => {
    await rolledBack(async (tx, customerId) => {
      const region = await tx.region.findFirstOrThrow({ select: { id: true } });
      const site = await tx.site.create({ data: { name: "สถานีไฟฟ้า ทดสอบ BW (ตัวอย่าง)", nameKey: siteKey("สถานีไฟฟ้า ทดสอบ BW (ตัวอย่าง)") } });
      const id = await create(tx, customerId, "บ.9974/2569", [bw({ origin: "สฟฟ.ทดสอบ BW (ตัวอย่าง)", destination: "ทดสอบ BW ปลาย (ตัวอย่าง)" })]);
      await tx.contract.update({ where: { id }, data: { regions: { connect: [{ id: region.id }] } } });
      // ฉบับแก้ไขเขียนชื่อต่างและกลับทิศ — ต้องไม่ถูกใช้เป็นชื่อเส้นทาง
      expect(await reviseContractTx(tx, id, rev("AMENDMENT", "01/01/2570", [bw({ origin: "ทดสอบ BW ปลาย (ตัวอย่าง)", destination: "สฟฟ.ทดสอบ  BW (ตัวอย่าง)" })]), TODAY)).toMatchObject({ revisionNo: 1 });
      await clearRoutes(tx, id);
      expect(await backfillBandwidthRoutesTx(tx)).toMatchObject({ routes: 1, lines: 2 });
      const [l0, l1] = await linesOf(tx, id);
      expect(l1.bandwidthRouteId).toBe(l0.bandwidthRouteId);
      const route = await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: l0.bandwidthRouteId! } });
      expect(route).toMatchObject({ origin: "สฟฟ.ทดสอบ BW (ตัวอย่าง)", destination: "ทดสอบ BW ปลาย (ตัวอย่าง)", originSiteId: site.id, destinationSiteId: null, regionId: region.id, deletedAt: null });
      expect(route.note).toBe("สร้างจากสัญญา บ.9974/2569 (ย้ายข้อมูลเดิม)");
    });
  });
});
