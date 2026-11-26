/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { createSegmentTx } from "@/lib/fiber/save";
import type { SegmentInput } from "@/lib/fiber/validate";
import { cancelReservationTx, createCoreReservationTx, moveReservedCoreTx, releaseItemTx, reservationIdsOfCoresTx, syncReservationsTx, updateReservationTx } from "./save";
import type { ReservationInput } from "./validate";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };

const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

/** รัน fn ใน auditedTransaction แล้ว rollback เสมอ */
async function rolledBack(fn: (tx: TX) => Promise<void>) {
  await expect(
    auditedTransaction(kbt, async (tx) => {
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

const sample: SegmentInput = {
  nodeA: "จุดทดสอบ (ตัวอย่าง) ก",
  nodeB: "จุดทดสอบ (ตัวอย่าง) ข",
  cableType: "ADSS",
  fiberStandard: "G.652D",
  totalCores: 12,
  distanceKm: "3.250",
  regionId: null,
  province: "ราชบุรี",
  district: "บ้านโป่ง",
  note: null,
};

const input: ReservationInput = { requesterName: "ผู้ขอ (ตัวอย่าง)", phone: null, orgKind: "INTERNAL", orgName: "หน่วยงานตัวอย่าง", customerId: null, reason: "จองให้งานทดสอบ (ตัวอย่าง)" };

async function setup(tx: TX) {
  const r = await createSegmentTx(tx, sample);
  if (!("ok" in r)) throw new Error("สร้างเส้นทางไม่สำเร็จ");
  const core = (n: number) => tx.coreAssignment.findFirstOrThrow({ where: { segmentId: r.id, coreNumber: n } });
  const reserve = async (numbers: number[]) => {
    const res = await createCoreReservationTx(tx, r.id, numbers, input, "test-kbt");
    if (!("ok" in res)) throw new Error("จองไม่สำเร็จ");
    return res.id;
  };
  const status = async (id: string) => (await tx.reservation.findUniqueOrThrow({ where: { id } })).status;
  return { segmentId: r.id, core, reserve, status };
}

describe.skipIf(!reachable)("reservations save (DB)", () => {
  afterAll(() => db.$disconnect());

  it("(a) จอง core 5,6: RESERVED + reservationId เดียวกัน + usedBy; audit การจอง 1 แถว", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const id = await reserve([5, 6]);
      for (const n of [5, 6]) expect(await core(n)).toMatchObject({ status: "RESERVED", reservationId: id, usedBy: input.orgName, statusReason: input.reason });
      expect(await tx.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ kind: "FIBER", status: "OPEN", createdBy: "test-kbt", phone: null });
      expect(await tx.auditLog.count({ where: { entity: "Reservation", entityId: id } })).toBe(1);
      expect(await reservationIdsOfCoresTx(tx, { segmentId, status: "RESERVED" })).toEqual([id]);
    });
  });

  it("(b) จอง core ที่ไม่ว่างซ้ำ → error และไม่เปลี่ยนอะไร; เส้นทางลบแล้ว/ไม่พบคู่สัญญา → error", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const id = await reserve([5]);
      const before = await tx.reservation.count();
      expect(await createCoreReservationTx(tx, segmentId, [4, 5], input, "test-kbt")).toEqual({ errors: { cores: "core 5 ไม่ว่าง" } });
      expect(await core(5)).toMatchObject({ status: "RESERVED", reservationId: id });
      expect(await core(4)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await tx.reservation.count()).toBe(before);

      expect(await createCoreReservationTx(tx, segmentId, [4], { ...input, orgKind: "EXTERNAL", customerId: "no-such" }, "test-kbt")).toEqual({ errors: { customerId: "ไม่พบคู่สัญญานี้" } });
      const customer = await db.customer.findFirstOrThrow({ select: { id: true, companyName: true } });
      const ok = await createCoreReservationTx(tx, segmentId, [4], { ...input, orgKind: "EXTERNAL", customerId: customer.id }, "test-kbt");
      expect(ok).toMatchObject({ ok: true });
      expect(await core(4)).toMatchObject({ usedBy: customer.companyName });

      await tx.fiberSegment.update({ where: { id: segmentId }, data: { deletedAt: new Date() } });
      expect(await createCoreReservationTx(tx, segmentId, [7], input, "test-kbt")).toMatchObject({ message: expect.any(String) });
    });
  });

  it("(c) ย้าย core ที่จอง 5→9; ย้ายไป core ไม่ว่าง/นอกช่วง/ต้นทางไม่ใช่การจอง → error ไม่เปลี่ยนอะไร", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const id = await reserve([5, 6]);
      expect(await moveReservedCoreTx(tx, segmentId, 5, 9)).toEqual({ ok: true });
      expect(await core(9)).toMatchObject({ status: "RESERVED", reservationId: id, usedBy: input.orgName, statusReason: input.reason });
      expect(await core(5)).toMatchObject({ status: "FREE", reservationId: null, usedBy: null, statusReason: null });

      expect(await moveReservedCoreTx(tx, segmentId, 9, 6)).toMatchObject({ message: expect.any(String) });
      expect(await moveReservedCoreTx(tx, segmentId, 9, 13)).toMatchObject({ message: expect.any(String) });
      expect(await moveReservedCoreTx(tx, segmentId, 9, 0)).toMatchObject({ message: expect.any(String) });
      expect(await moveReservedCoreTx(tx, segmentId, 1, 2)).toMatchObject({ message: expect.any(String) });
      expect(await core(9)).toMatchObject({ status: "RESERVED", reservationId: id });
      expect(await core(6)).toMatchObject({ status: "RESERVED", reservationId: id });
      expect(await core(2)).toMatchObject({ status: "FREE" });
    });
  });

  it("(d) ปล่อยรายการทีละตัว: ยัง OPEN จนตัวสุดท้าย → CANCELLED; รายการของการจองอื่นปล่อยไม่ได้", async () => {
    await rolledBack(async (tx) => {
      const { core, reserve, status } = await setup(tx);
      const id = await reserve([6, 9]);
      const other = await reserve([1]);
      const c6 = await core(6);
      expect(await releaseItemTx(tx, other, c6.id)).toMatchObject({ message: expect.any(String) });
      expect(await releaseItemTx(tx, id, c6.id)).toEqual({ ok: true });
      expect(await core(6)).toMatchObject({ status: "FREE", reservationId: null, usedBy: null, statusReason: null });
      expect(await status(id)).toBe("OPEN");
      expect(await releaseItemTx(tx, id, (await core(9)).id)).toEqual({ ok: true });
      expect(await status(id)).toBe("CANCELLED");
      expect(await status(other)).toBe("OPEN");
    });
  });

  it("(e) ยกเลิกการจอง: ปล่อยครบ + CANCELLED", async () => {
    await rolledBack(async (tx) => {
      const { core, reserve, status } = await setup(tx);
      const id = await reserve([2, 3]);
      expect(await cancelReservationTx(tx, id)).toEqual({ ok: true });
      for (const n of [2, 3]) expect(await core(n)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await status(id)).toBe("CANCELLED");
    });
  });

  it("(f) ผูกบางส่วนแล้วยกเลิก: ปล่อยเฉพาะที่ยังเปิด การจองเป็น LINKED + contractId ตามสัญญาของ core ที่ผูก", async () => {
    const item = await db.serviceLineItem.findFirstOrThrow({ select: { id: true, phase: { select: { revision: { select: { contractId: true } } } } } });
    await rolledBack(async (tx) => {
      const { core, reserve, status } = await setup(tx);
      const id = await reserve([2, 3]);
      await tx.coreAssignment.update({ where: { id: (await core(2)).id }, data: { status: "IN_USE", serviceLineItemId: item.id } });
      await syncReservationsTx(tx, [id]);
      expect(await status(id)).toBe("OPEN");
      expect(await cancelReservationTx(tx, id)).toEqual({ ok: true });
      expect(await core(3)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await core(2)).toMatchObject({ status: "IN_USE", reservationId: id });
      expect(await tx.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "LINKED", contractId: item.phase.revision.contractId });
    });
  });

  it("(g) แก้การจอง: เหตุผลใหม่ลงที่ core ที่ยังเปิด; การจองที่ไม่ใช่ OPEN แก้ไม่ได้", async () => {
    await rolledBack(async (tx) => {
      const { core, reserve } = await setup(tx);
      const id = await reserve([2, 3]);
      const next = { ...input, reason: "เหตุผลใหม่ (ตัวอย่าง)", orgName: "หน่วยงานใหม่ (ตัวอย่าง)", requesterName: "ผู้ขอใหม่" };
      expect(await updateReservationTx(tx, id, next)).toEqual({ ok: true });
      expect(await core(2)).toMatchObject({ statusReason: next.reason, usedBy: next.orgName });
      expect(await tx.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ reason: next.reason, requesterName: next.requesterName });

      expect(await cancelReservationTx(tx, id)).toEqual({ ok: true });
      expect(await updateReservationTx(tx, id, input)).toMatchObject({ message: expect.any(String) });
      expect(await updateReservationTx(tx, "no-such", input)).toMatchObject({ message: expect.any(String) });
    });
  });

  it("sync นับ port ด้วย: port ที่ยังไม่ผูกสัญญา = เปิด, ผูกสัญญาแล้ว = ผูก; ปล่อย port ลบแถว", async () => {
    const site = await db.site.findFirstOrThrow({ select: { id: true } });
    const contract = await db.contract.findFirstOrThrow({ select: { id: true } });
    await rolledBack(async (tx) => {
      const res = await tx.reservation.create({ data: { kind: "BANDWIDTH", requesterName: "x", orgKind: "INTERNAL", orgName: "y", reason: "z", createdBy: "test-kbt" }, select: { id: true } });
      const dev = await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ROUTER", name: "อุปกรณ์ทดสอบ (ตัวอย่าง)", portCount: 4, createdBy: "test-kbt" }, select: { id: true } });
      const mk = (portNo: number, contractId: string | null) =>
        tx.bandwidthPort.create({ data: { deviceId: dev.id, portNo, ownerType: "PEA", ownerName: "y", contractId, reservationId: res.id, updatedBy: "test-kbt" }, select: { id: true } });
      const open = await mk(1, null);
      await mk(2, contract.id);
      await syncReservationsTx(tx, [res.id]);
      expect(await tx.reservation.findUniqueOrThrow({ where: { id: res.id } })).toMatchObject({ status: "OPEN", contractId: contract.id });
      expect(await releaseItemTx(tx, res.id, open.id)).toEqual({ ok: true });
      expect(await tx.bandwidthPort.count({ where: { id: open.id } })).toBe(0);
      expect(await tx.reservation.findUniqueOrThrow({ where: { id: res.id } })).toMatchObject({ status: "LINKED", contractId: contract.id });
    });
  });
});
