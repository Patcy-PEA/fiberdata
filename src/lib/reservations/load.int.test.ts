/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it, vi } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { createSegmentTx } from "@/lib/fiber/save";
import type { SegmentInput } from "@/lib/fiber/validate";
import { bindPortTx, confirmReservationTx, createCoreReservationTx, createPortReservationTx } from "./save";
import type { ReservationInput } from "./validate";

vi.mock("server-only", () => ({}));
const { listReservations, loadOpenReservedPorts, reservationsOfDevice, reservationsOfSegment } = await import("./load");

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

const segment = (n: string): SegmentInput => ({
  nodeA: `จุดทดสอบโหลดการจอง (ตัวอย่าง) ${n}ก`,
  nodeB: `จุดทดสอบโหลดการจอง (ตัวอย่าง) ${n}ข`,
  cableType: "ADSS",
  fiberStandard: "G.652D",
  totalCores: 12,
  distanceKm: "1.000",
  regionId: null,
  province: "ราชบุรี",
  district: "บ้านโป่ง",
  note: null,
});

const input: ReservationInput = { requesterName: "ผู้ขอ (ตัวอย่าง)", phone: null, orgKind: "INTERNAL", orgName: "หน่วยงานตัวอย่าง", customerId: null, reason: "จองให้งานทดสอบ (ตัวอย่าง)" };

function ok<T>(r: T): Extract<T, { ok: true }> {
  if (!r || typeof r !== "object" || !("ok" in r)) throw new Error(`ไม่สำเร็จ: ${JSON.stringify(r)}`);
  return r as Extract<T, { ok: true }>;
}

describe.skipIf(!reachable)("reservations load (DB)", () => {
  afterAll(() => db.$disconnect());

  it("listReservations / reservationsOfSegment / reservationsOfDevice / loadOpenReservedPorts", async () => {
    await rolledBack(async (tx) => {
      const a = ok(await createSegmentTx(tx, segment("A")));
      const b = ok(await createSegmentTx(tx, segment("B")));
      const coreRes = ok(await createCoreReservationTx(tx, a.id, [5, 6], input, "test-kbt")).id;
      const otherRes = ok(await createCoreReservationTx(tx, b.id, [1], input, "test-kbt")).id;

      const fiber = await listReservations("FIBER", tx);
      const row = fiber.find((r) => r.id === coreRes)!;
      expect(row).toMatchObject({ kind: "FIBER", status: "OPEN", orgName: input.orgName, phone: null, contract: null });
      expect(row.items.map((i) => i.label)).toEqual([`core 5 · ${segment("A").nodeA} → ${segment("A").nodeB}`, `core 6 · ${segment("A").nodeA} → ${segment("A").nodeB}`]);
      expect(row.items[0]).toMatchObject({ href: `/fiber/${a.id}`, open: true });
      expect(row).toMatchObject({ confirmedAt: null, confirmedBy: null, decisionNote: null });
      expect(fiber[0].createdAt.getTime()).toBeGreaterThanOrEqual(fiber[fiber.length - 1].createdAt.getTime());

      await tx.document.create({ data: { kind: "OTHER", title: "หนังสือขอจอง", fileKey: `test-rsv-load-${Date.now()}.pdf`, fileName: "จอง.pdf", mimeType: "application/pdf", sizeBytes: 10, uploadedBy: "test-kbt", reservationId: coreRes } });
      expect((await listReservations("FIBER", tx)).find((r) => r.id === coreRes)!.files).toMatchObject([{ title: "หนังสือขอจอง", fileName: "จอง.pdf", sizeBytes: 10 }]);

      const ofA = await reservationsOfSegment(a.id, tx);
      expect(ofA.map((r) => r.id)).toEqual([coreRes]);
      expect(ofA.map((r) => r.id)).not.toContain(otherRes);

      // port: อุปกรณ์ + สัญญาตัวอย่างที่มีวงจร "สนญ."
      const site = await tx.site.create({ data: { name: "สฟฟ.ทดสอบโหลดการจอง (ตัวอย่าง)", nameKey: `test-rsv-load-${Date.now()}` } });
      const customer = await tx.customer.create({ data: { companyName: "บริษัท ตัวอย่างโหลดการจอง จำกัด" } });
      const contract = await tx.contract.create({ data: { contractNo: `ทดสอบ-RSV-LOAD-${Date.now()}`, customerId: customer.id } });
      const rev = await tx.contractRevision.create({ data: { contractId: contract.id, revisionNo: 0, revisionType: "ORIGINAL" } });
      const phase = await tx.revisionPhase.create({ data: { revisionId: rev.id, phaseNo: 1, monthlyTotal: "4115" } });
      const route = await tx.bandwidthRoute.create({ data: { origin: "สนญ. (ทดสอบโหลดการจอง)", originSiteId: site.id }, select: { id: true } });
      await tx.serviceLineItem.create({ data: { phaseId: phase.id, lineNo: 1, serviceType: "BANDWIDTH", bandwidthRouteId: route.id, origin: "สนญ.", destination: null, quantity: "2", quantityUnit: "MBPS", monthlyAmount: "4115" } });
      const dev = await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ROUTER", name: "อุปกรณ์ทดสอบ (ตัวอย่าง)", portCount: 8, createdBy: "test-kbt" }, select: { id: true } });
      const portRes = ok(await createPortReservationTx(tx, dev.id, [3, 4], { ...input, orgKind: "EXTERNAL", customerId: customer.id }, "test-kbt")).id;
      ok(await confirmReservationTx(tx, portRes, "test-tech"));
      ok(await bindPortTx(tx, dev.id, 4, { routeId: route.id, contractId: contract.id }, "test-kbt"));

      const bw = await listReservations("BANDWIDTH", tx);
      const prow = bw.find((r) => r.id === portRes)!;
      expect(prow.items.map((i) => [i.label, i.open])).toEqual([
        [`port 3 · ${site.name} · อุปกรณ์ทดสอบ (ตัวอย่าง)`, true],
        [`port 4 · ${site.name} · อุปกรณ์ทดสอบ (ตัวอย่าง)`, false],
      ]);
      expect(prow.items[0].href).toBe(`/bandwidth/devices/${dev.id}`);
      expect(prow).toMatchObject({ customerId: customer.id, contract: { id: contract.id, contractNo: contract.contractNo } });
      expect(bw.some((r) => r.id === coreRes)).toBe(false);
      expect(fiber.some((r) => r.id === portRes)).toBe(false);

      expect((await reservationsOfDevice(dev.id, tx)).map((r) => r.id)).toEqual([portRes]);

      // port ของใบที่ยังรอยืนยันไม่อยู่ในตัวเลือก "ใช้ port ที่จองไว้"
      const waiting = ok(await createPortReservationTx(tx, dev.id, [6], { ...input, orgKind: "EXTERNAL", customerId: customer.id }, "test-kbt")).id;
      expect((await loadOpenReservedPorts(tx)).some((p) => p.reservationId === waiting)).toBe(false);
      const reserved = (await loadOpenReservedPorts(tx)).filter((p) => p.deviceId === dev.id);
      expect(reserved).toEqual([{ deviceId: dev.id, portNo: 3, deviceName: "อุปกรณ์ทดสอบ (ตัวอย่าง)", siteName: site.name, reservationId: portRes, orgName: customer.companyName, customerId: customer.id }]);
    });
  });
  it("suggestions: ใบจองภายนอกที่เลือกคู่สัญญาเดิม → แนะนำสัญญาเดียวกันที่รอระบุ core บนเส้นทางนั้น (ภายใน/ชื่อพิมพ์เอง/คู่สัญญาอื่น ไม่แนะนำ)", async () => {
    await rolledBack(async (tx) => {
      const a = ok(await createSegmentTx(tx, segment("S")));
      const customer = await tx.customer.create({ data: { companyName: "บริษัท ตัวอย่างแนะนำผูก จำกัด" } });
      const other = await tx.customer.create({ data: { companyName: "บริษัท ตัวอย่างอื่น จำกัด" } });
      const contract = await tx.contract.create({ data: { contractNo: `ทดสอบ-RSV-SUG-${Date.now()}`, customerId: customer.id } });
      const rev = await tx.contractRevision.create({ data: { contractId: contract.id, revisionNo: 0, revisionType: "ORIGINAL" } });
      const phase = await tx.revisionPhase.create({ data: { revisionId: rev.id, phaseNo: 1, monthlyTotal: "1000" } });
      const line = await tx.serviceLineItem.create({ data: { phaseId: phase.id, lineNo: 1, serviceType: "DARK_FIBER", fiberSegmentId: a.id, origin: "จุดทดสอบ", quantity: "2", quantityUnit: "CORE", monthlyAmount: "1000" } });
      // รอระบุ 2 core (แถวไม่มีเลข)
      await tx.coreAssignment.createMany({ data: [0, 1].map(() => ({ segmentId: a.id, serviceLineItemId: line.id, status: "PENDING" as const })) });

      const ext = ok(await createCoreReservationTx(tx, a.id, [7, 8, 9], { ...input, orgKind: "EXTERNAL", orgName: customer.companyName, customerId: customer.id }, "test-kbt")).id;
      const typed = ok(await createCoreReservationTx(tx, a.id, [10], { ...input, orgKind: "EXTERNAL", orgName: "ชื่อพิมพ์เอง (ตัวอย่าง)" }, "test-kbt")).id;
      const wrong = ok(await createCoreReservationTx(tx, a.id, [11], { ...input, orgKind: "EXTERNAL", orgName: other.companyName, customerId: other.id }, "test-kbt")).id;
      const internal = ok(await createCoreReservationTx(tx, a.id, [12], input, "test-kbt")).id;

      const rows = new Map((await reservationsOfSegment(a.id, tx)).map((r) => [r.id, r]));
      // เลือกให้ไม่เกินจำนวนที่รอระบุ (2 จาก 3 core ที่จอง)
      // ใบที่ยังรอเชื่อมต่อใช้งานยังผูกไม่ได้ → ไม่มีคำแนะนำ
      expect(rows.get(ext)!.suggestions).toEqual([]);
      ok(await confirmReservationTx(tx, ext, "test-tech"));
      rows.clear();
      for (const r of await reservationsOfSegment(a.id, tx)) rows.set(r.id, r);
      expect(rows.get(ext)!.suggestions).toEqual([{ href: `/fiber/${a.id}?assign=${line.id}&cores=7,8`, contractNo: contract.contractNo, pending: 2, cores: [7, 8] }]);
      for (const id of [typed, wrong, internal]) expect(rows.get(id)!.suggestions).toEqual([]);
    });
  });
  it("ใบยืนยันแล้ว: core ใช้งานที่ถืออยู่ยังเป็นรายการเปิด; ภายในที่ยืนยันแล้วไม่มีรายการ", async () => {
    await rolledBack(async (tx) => {
      const a = ok(await createSegmentTx(tx, segment("C")));
      const ext = ok(await createCoreReservationTx(tx, a.id, [2, 3], { ...input, orgKind: "EXTERNAL", orgName: "บริษัท ยืนยันแล้ว (ตัวอย่าง)" }, "test-kbt")).id;
      const inside = ok(await createCoreReservationTx(tx, a.id, [4], input, "test-kbt")).id;
      ok(await confirmReservationTx(tx, ext, "test-tech"));
      ok(await confirmReservationTx(tx, inside, "test-tech"));
      const rows = new Map((await listReservations("FIBER", tx)).map((r) => [r.id, r]));
      expect(rows.get(ext)).toMatchObject({ status: "CONFIRMED", confirmedBy: "test-tech", confirmedAt: expect.any(Date) });
      expect(rows.get(ext)!.items.map((i) => i.open)).toEqual([true, true]);
      expect(rows.get(inside)).toMatchObject({ status: "CONFIRMED", items: [] });
    });
  });
  it("ใบพบใช้งานอยู่แล้ว (observed): แถวมี observed=true, คำแนะนำผูกสัญญาขึ้นได้; ใบจองธรรมดา observed=false", async () => {
    await rolledBack(async (tx) => {
      const a = ok(await createSegmentTx(tx, segment("O")));
      const customer = await tx.customer.create({ data: { companyName: "บริษัท ตัวอย่างพบใช้งาน จำกัด" } });
      const contract = await tx.contract.create({ data: { contractNo: `ทดสอบ-RSV-OBSL-${Date.now()}`, customerId: customer.id } });
      const rev = await tx.contractRevision.create({ data: { contractId: contract.id, revisionNo: 0, revisionType: "ORIGINAL" } });
      const phase = await tx.revisionPhase.create({ data: { revisionId: rev.id, phaseNo: 1, monthlyTotal: "1000" } });
      const line = await tx.serviceLineItem.create({ data: { phaseId: phase.id, lineNo: 1, serviceType: "DARK_FIBER", fiberSegmentId: a.id, origin: "จุดทดสอบ", quantity: "2", quantityUnit: "CORE", monthlyAmount: "1000" } });
      await tx.coreAssignment.createMany({ data: [0, 1].map(() => ({ segmentId: a.id, serviceLineItemId: line.id, status: "PENDING" as const })) });
      const ext = { ...input, orgKind: "EXTERNAL" as const, orgName: customer.companyName, customerId: customer.id };
      const seen = ok(await createCoreReservationTx(tx, a.id, [3, 4], ext, "test-tech", { observed: true })).id;
      const plain = ok(await createCoreReservationTx(tx, a.id, [5], input, "test-kbt")).id;
      const rows = new Map((await reservationsOfSegment(a.id, tx)).map((r) => [r.id, r]));
      expect(rows.get(seen)).toMatchObject({ observed: true, status: "CONFIRMED", confirmedBy: "test-tech" });
      expect(rows.get(seen)!.suggestions).toEqual([{ href: `/fiber/${a.id}?assign=${line.id}&cores=3,4`, contractNo: contract.contractNo, pending: 2, cores: [3, 4] }]);
      expect(rows.get(plain)).toMatchObject({ observed: false });
    });
  });
});
