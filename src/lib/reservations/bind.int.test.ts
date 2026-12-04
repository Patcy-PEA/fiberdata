/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 * สัญญาผูก core ที่จองไว้ / คืน core แล้วสถานะการจองตามไปด้วย
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { cancelContractTx } from "@/lib/contracts/cancel";
import { createContractTx } from "@/lib/contracts/save";
import { emptyLine, parseHeader, parseRevision } from "@/lib/contracts/validate";
import { db, type TX } from "@/lib/db";
import { assignLineCoresTx, createSegmentTx, setCoreStatusTx } from "@/lib/fiber/save";
import type { SegmentInput } from "@/lib/fiber/validate";
import { confirmReservationTx, createCoreReservationTx } from "./save";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const TODAY = "2026-11-10";

const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

async function rolledBack(fn: (tx: TX) => Promise<void>) {
  await expect(
    auditedTransaction(kbt, async (tx) => {
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

const sample: SegmentInput = {
  nodeA: "จุดทดสอบผูกการจอง (ตัวอย่าง) ก",
  nodeB: "จุดทดสอบผูกการจอง (ตัวอย่าง) ข",
  cableType: "ADSS",
  fiberStandard: "G.652D",
  totalCores: 12,
  distanceKm: "3.250",
  regionId: null,
  province: "ราชบุรี",
  district: "บ้านโป่ง",
  note: null,
};

/** เส้นทางใหม่ + ตัวช่วยจองให้คู่สัญญา A / สร้างสัญญาของคู่สัญญา B ที่ใช้ 1 core บนเส้นทางนั้น (coreNumbers = "" → รอระบุ) */
async function setup(tx: TX) {
  const [a, b] = await tx.customer.findMany({ select: { id: true }, orderBy: { id: "asc" }, take: 2 });
  const s = await createSegmentTx(tx, sample);
  if (!("ok" in s)) throw new Error("สร้างเส้นทางไม่สำเร็จ");
  const reserveForA = async (numbers: number[]) => {
    const r = await createCoreReservationTx(tx, s.id, numbers, { requesterName: "ผู้ขอ (ตัวอย่าง)", phone: null, orgKind: "EXTERNAL", orgName: "", customerId: a.id, reason: "จองให้คำขอทดสอบ (ตัวอย่าง)" }, "test-kbt");
    if (!("ok" in r)) throw new Error(JSON.stringify(r));
    return r.id;
  };
  const createContract = async (coreNumbers = "") => {
    const h = parseHeader({ contractNo: "บ.9981/2569", customerId: b.id, guaranteeType: "E_LG", regionId: "", autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
    const rev = parseRevision({
      revisionType: "ORIGINAL",
      signedDate: "01/10/2569",
      documentRefs: "",
      note: "",
      guaranteeAmount: "",
      phases: [
        {
          effectiveStart: "01/10/2569",
          effectiveEnd: "30/09/2572",
          lines: [{ ...emptyLine("DARK_FIBER"), origin: sample.nodeA, destination: sample.nodeB, distanceKm: sample.distanceKm, quantity: "1", coreNumbers, fiberSegmentId: s.id }],
        },
      ],
    });
    if (!h.ok || !rev.ok) throw new Error("parse failed");
    const k = await createContractTx(tx, h.data, rev.data, TODAY);
    if (!("id" in k)) throw new Error(JSON.stringify(k));
    const li = await tx.serviceLineItem.findFirstOrThrow({ where: { phase: { revision: { contractId: k.id } }, fiberSegmentId: s.id }, select: { id: true } });
    return { contractId: k.id, lineItemId: li.id };
  };
  const core = (n: number) => tx.coreAssignment.findFirstOrThrow({ where: { segmentId: s.id, coreNumber: n }, select: { status: true, serviceLineItemId: true, reservationId: true, statusReason: true, usedBy: true } });
  const reservation = (id: string) => tx.reservation.findUniqueOrThrow({ where: { id }, select: { status: true, contractId: true } });
  return { segmentId: s.id, reserveForA, createContract, core, reservation };
}

describe.skipIf(!reachable)("ผูกสัญญากับ core ที่จอง (DB)", () => {
  afterAll(() => db.$disconnect());

  it("(a) จอง core 5 ให้บริษัท A (กบข. ยืนยันแล้ว) แล้วรายการสัญญาบริษัท B เลือก core 5 → ใช้งาน + การจอง LINKED กับสัญญา B", async () => {
    await rolledBack(async (tx) => {
      const t = await setup(tx);
      const rid = await t.reserveForA([5]);
      expect(await confirmReservationTx(tx, rid, "test-tech")).toEqual({ ok: true });
      const { contractId, lineItemId } = await t.createContract();
      expect(await assignLineCoresTx(tx, t.segmentId, lineItemId, [5])).toEqual({ ok: true });
      expect(await t.core(5)).toEqual({ status: "IN_USE", serviceLineItemId: lineItemId, reservationId: rid, statusReason: null, usedBy: null });
      expect(await t.reservation(rid)).toEqual({ status: "LINKED", contractId });
    });
  });

  it("(e) core ที่รอ กบข. ยืนยันจองผูกสัญญาไม่ได้: ระบุเลขในแผงได้ error / ระบุในสัญญาตกเป็นรอระบุ core ไม่เปลี่ยน", async () => {
    await rolledBack(async (tx) => {
      const t = await setup(tx);
      const rid = await t.reserveForA([5]);
      // ระบุเลขในสัญญา → core ไม่ว่าง จึงตกเป็นรอระบุ
      const { lineItemId } = await t.createContract("5");
      expect(await t.core(5)).toMatchObject({ status: "RESERVED", serviceLineItemId: null, reservationId: rid });
      expect(await tx.coreAssignment.findMany({ where: { serviceLineItemId: lineItemId }, select: { coreNumber: true, status: true } })).toEqual([{ coreNumber: null, status: "PENDING" }]);
      // ระบุเลขจากแผงระบุเลข core → server ปฏิเสธ
      expect(await assignLineCoresTx(tx, t.segmentId, lineItemId, [5])).toEqual({ errors: { cores: "core 5 ไม่ว่าง" } });
      expect(await t.core(5)).toMatchObject({ status: "RESERVED", serviceLineItemId: null, reservationId: rid });
      expect(await t.reservation(rid)).toEqual({ status: "OPEN", contractId: null });
    });
  });

  it("(b) core RESERVED แบบเดิม (ไม่มี reservationId) ถูกสัญญาใหม่ระบุเลข → ใช้งาน ไม่เกิดแถวรอระบุ", async () => {
    await rolledBack(async (tx) => {
      const t = await setup(tx);
      expect(await setCoreStatusTx(tx, t.segmentId, 7, { status: "RESERVED", statusReason: "จองแบบเดิม (ตัวอย่าง)", usedBy: "หน่วยงานเดิม (ตัวอย่าง)" })).toEqual({ ok: true });
      const { lineItemId } = await t.createContract("7");
      expect(await t.core(7)).toEqual({ status: "IN_USE", serviceLineItemId: lineItemId, reservationId: null, statusReason: null, usedBy: null });
      expect(await tx.coreAssignment.count({ where: { serviceLineItemId: lineItemId, status: "PENDING" } })).toBe(0);
    });
  });

  it("สัญญาระบุเลข core ที่ กฟภ.ใช้เอง → รอระบุ 1 แถว core เดิมไม่เปลี่ยน", async () => {
    await rolledBack(async (tx) => {
      const t = await setup(tx);
      const internal = { status: "PEA_INTERNAL" as const, statusReason: "ใช้สื่อสาร SCADA (ตัวอย่าง)", usedBy: "กฟจ.ตัวอย่าง" };
      expect(await setCoreStatusTx(tx, t.segmentId, 8, internal)).toEqual({ ok: true });
      const { lineItemId } = await t.createContract("8");
      expect(await t.core(8)).toEqual({ ...internal, serviceLineItemId: null, reservationId: null });
      expect(await tx.coreAssignment.findMany({ where: { serviceLineItemId: lineItemId }, select: { coreNumber: true, status: true } })).toEqual([{ coreNumber: null, status: "PENDING" }]);
    });
  });

  it("ตั้งสถานะ core ที่ถูกจองผ่านการจองไม่ได้ (ต้องปล่อยจากการจอง); core จองแบบเดิมยังตั้งเป็นว่างได้", async () => {
    await rolledBack(async (tx) => {
      const t = await setup(tx);
      const rid = await t.reserveForA([5]);
      const before = await t.core(5);
      const FREE = { status: "FREE" as const, statusReason: null, usedBy: null };
      expect(await setCoreStatusTx(tx, t.segmentId, 5, FREE)).toEqual({ message: "core 5 ถูกจองอยู่ — ยกเลิกจอง core นี้ก่อน (ไม่ใช่เปลี่ยนสถานะที่นี่)" });
      expect(await setCoreStatusTx(tx, t.segmentId, 5, { status: "FAULTY", statusReason: "ทดสอบ", usedBy: null })).toMatchObject({ message: expect.stringContaining("ถูกจองอยู่") });
      expect(await t.core(5)).toEqual(before);
      expect(await t.reservation(rid)).toEqual({ status: "OPEN", contractId: null });

      expect(await setCoreStatusTx(tx, t.segmentId, 7, { status: "RESERVED", statusReason: "จองแบบเดิม (ตัวอย่าง)", usedBy: null })).toEqual({ ok: true });
      expect(await setCoreStatusTx(tx, t.segmentId, 7, FREE)).toEqual({ ok: true });
      expect(await t.core(7)).toEqual({ ...FREE, serviceLineItemId: null, reservationId: null });
    });
  });

  it("(c) ยกเลิกสัญญา (ถึงวันมีผล) ที่ถือ core จากการจอง → core ว่าง ตัด reservationId การจองยัง LINKED กับสัญญาเดิม", async () => {
    await rolledBack(async (tx) => {
      const t = await setup(tx);
      const rid = await t.reserveForA([5]);
      expect(await confirmReservationTx(tx, rid, "test-tech")).toEqual({ ok: true });
      const { contractId } = await t.createContract("5");
      expect(await t.reservation(rid)).toEqual({ status: "LINKED", contractId });
      expect(await cancelContractTx(tx, contractId, "2026-11-01", null, TODAY)).toEqual({ ok: true, released: true });
      expect(await t.core(5)).toEqual({ status: "FREE", serviceLineItemId: null, reservationId: null, statusReason: null, usedBy: null });
      expect(await t.reservation(rid)).toEqual({ status: "LINKED", contractId });
    });
  });

  it("(d) ฝ่ายเทคนิคเอาเลข core ที่ผูกจากการจองออก → core ว่าง ตัด reservationId การจองยัง LINKED กับสัญญาเดิม", async () => {
    await rolledBack(async (tx) => {
      const t = await setup(tx);
      const rid = await t.reserveForA([5]);
      expect(await confirmReservationTx(tx, rid, "test-tech")).toEqual({ ok: true });
      const { contractId, lineItemId } = await t.createContract();
      expect(await assignLineCoresTx(tx, t.segmentId, lineItemId, [5])).toEqual({ ok: true });
      expect(await assignLineCoresTx(tx, t.segmentId, lineItemId, [])).toEqual({ ok: true });
      expect(await t.core(5)).toEqual({ status: "FREE", serviceLineItemId: null, reservationId: null, statusReason: null, usedBy: null });
      expect(await t.reservation(rid)).toEqual({ status: "LINKED", contractId });
    });
  });
});
