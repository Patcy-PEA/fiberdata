/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { createSegmentTx, setCoreStatusTx } from "@/lib/fiber/save";
import type { SegmentInput } from "@/lib/fiber/validate";
import { clearPortTx, movePortTx, setPortTx } from "@/lib/bandwidth/save";
import { deleteContractsTx } from "@/lib/contracts/delete";
import { ReservationConflict, attachReservationFileTx, bindPortTx, confirmReservationTx, rejectReservationTx, deleteReservationFileTx, updateReservationFileTx, cancelReservationTx, createCoreReservationTx, createPortReservationTx, moveReservedCoreTx, releaseItemTx, setNoContractTx, reservationIdsOfCoresTx, reservationIdsOfPortsTx, syncReservationsTx, updateReservationTx } from "./save";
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

  /** tx ที่ <model>.<method> คืนค่าที่อ่านไว้ก่อน (จำลอง tx อื่นแย่ง core/port ไประหว่างอ่านกับเขียน) */
  const staleTx = (
    tx: TX,
    model: "coreAssignment" | "bandwidthPort" | "reservation",
    method: "findMany" | "findFirst" | "findUnique",
    fake: (args: { where: { coreNumber?: number } }, real: () => Promise<unknown>) => Promise<unknown>,
  ) => {
    const bind = (o: object, k: string | symbol) => {
      const v = Reflect.get(o, k);
      return typeof v === "function" ? v.bind(o) : v;
    };
    const delegate = new Proxy(tx[model], { get: (c, k) => (k === method ? (args: never) => fake(args, () => bind(c, k)(args)) : bind(c, k)) });
    return new Proxy(tx, { get: (t, k) => (k === model ? delegate : bind(t, k)) }) as TX;
  };
  /** รัน fn ภายใน savepoint แล้วย้อนกลับเฉพาะส่วนนั้น — ตรวจว่าการโยน error ทิ้งงานที่เขียนไปแล้วทั้งหมด */
  async function inSavepoint(tx: TX, fn: () => Promise<unknown>) {
    await tx.$executeRawUnsafe("SAVEPOINT race");
    const err = await fn().then(() => null, (e: unknown) => e);
    await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT race");
    return err;
  }

  it("race: จอง core ที่ tx อื่นเพิ่งแย่งไป (อ่านได้ค่าเก่าว่าง) → ReservationConflict 'core N ไม่ว่าง' ไม่เขียนทับ", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const winner = await reserve([5]);
      const snapshot = (await tx.coreAssignment.findMany({ where: { segmentId }, select: { id: true, coreNumber: true, status: true, serviceLineItemId: true } })).map((r) =>
        r.coreNumber === 5 ? { ...r, status: "FREE" as const } : r,
      );
      const before = await tx.reservation.count();
      const stale = staleTx(tx, "coreAssignment", "findMany", async () => snapshot);
      // core 4 ถูกเขียนก่อน แล้ว core 5 แพ้ → ต้องโยน (ไม่ใช่ return) เพื่อให้ทั้ง tx ย้อนกลับ
      const err = await inSavepoint(tx, () => createCoreReservationTx(stale, segmentId, [4, 5], input, "test-kbt"));
      expect(err).toBeInstanceOf(ReservationConflict);
      expect((err as Error).message).toBe("core 5 ไม่ว่าง");
      expect(await core(5)).toMatchObject({ status: "RESERVED", reservationId: winner });
      expect(await core(4)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await tx.reservation.count()).toBe(before);
    });
  });

  it("race: ย้ายการจองไป core ที่ tx อื่นเพิ่งแย่งไป / ต้นทางถูกปล่อยไปแล้ว → ReservationConflict ไม่เขียนทับ", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const mine = await reserve([5]);
      const other = await reserve([9]);
      const dst = staleTx(tx, "coreAssignment", "findFirst", async (args, real) =>
        args.where.coreNumber === 9 ? { ...((await real()) as object), status: "FREE", serviceLineItemId: null, reservationId: null } : real(),
      );
      const err = await inSavepoint(tx, () => moveReservedCoreTx(dst, segmentId, 5, 9));
      expect(err).toBeInstanceOf(ReservationConflict);
      expect((err as Error).message).toBe("core 9 ไม่ว่าง");
      expect(await core(9)).toMatchObject({ status: "RESERVED", reservationId: other });
      expect(await core(5)).toMatchObject({ status: "RESERVED", reservationId: mine });

      // ต้นทางถูกปล่อยระหว่างทาง: อ่านได้ว่ายังจองอยู่ แต่จริงว่างแล้ว → ปลายทางที่ยึดไปแล้วต้องย้อนกลับ
      const c5 = await core(5);
      expect(await releaseItemTx(tx, mine, c5.id)).toEqual({ ok: true });
      const src = staleTx(tx, "coreAssignment", "findFirst", async (args, real) => (args.where.coreNumber === 5 ? c5 : real()));
      const err2 = await inSavepoint(tx, () => moveReservedCoreTx(src, segmentId, 5, 7));
      expect(err2).toBeInstanceOf(ReservationConflict);
      expect((err2 as Error).message).toBe("core 5 ไม่ได้ถูกจองไว้");
      expect(await core(7)).toMatchObject({ status: "FREE", reservationId: null });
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

  it("แก้ไขพร้อมเอาบางรายการออก: แก้รายละเอียด + คืน core ที่เอาออกใน tx เดียว; id ผิด → ย้อนทั้งหมด", async () => {
    await rolledBack(async (tx) => {
      const { core, reserve, status } = await setup(tx);
      const id = await reserve([4, 5]);
      const other = await reserve([7]);
      const changed = { ...input, reason: "เหตุผลใหม่ (ตัวอย่าง)" };
      expect(await updateReservationTx(tx, id, changed, [(await core(4)).id])).toEqual({ ok: true });
      expect(await core(4)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await core(5)).toMatchObject({ status: "RESERVED", reservationId: id, statusReason: "เหตุผลใหม่ (ตัวอย่าง)" });
      expect(await status(id)).toBe("OPEN");
      // รายการของใบจองอื่น → throw (action ย้อน tx ทั้งก้อน)
      await expect(updateReservationTx(tx, id, input, [(await core(7)).id])).rejects.toBeInstanceOf(ReservationConflict);
      expect(await status(other)).toBe("OPEN");
    });
  });

  it("เอกสารแนบของใบจอง: แนบ/แก้คำอธิบาย/ลบ ได้เฉพาะของใบนั้น และผูกกับใบ (ไม่ใช่ราย core)", async () => {
    await rolledBack(async (tx) => {
      const { reserve } = await setup(tx);
      const id = await reserve([4, 5]);
      const other = await reserve([7]);
      const up = { key: `test-rsv-doc-${Date.now()}.pdf`, fileName: "หนังสือขอจอง.pdf", mimeType: "application/pdf", sizeBytes: 1234 };
      const a = await attachReservationFileTx(tx, id, up, "หนังสือขอจอง", "test-kbt");
      if (!("ok" in a)) throw new Error("แนบไม่สำเร็จ");
      expect(await tx.document.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ kind: "OTHER", reservationId: id, title: "หนังสือขอจอง", fileName: up.fileName });
      expect(await attachReservationFileTx(tx, "ไม่มีจริง", { ...up, key: up.key + "x" }, null, "test-kbt")).toMatchObject({ message: expect.any(String) });

      expect(await updateReservationFileTx(tx, other, a.id, "ของใบอื่น")).toMatchObject({ message: expect.any(String) });
      expect(await updateReservationFileTx(tx, id, a.id, "แก้แล้ว")).toEqual({ ok: true });
      expect((await tx.document.findUniqueOrThrow({ where: { id: a.id } })).title).toBe("แก้แล้ว");

      expect(await deleteReservationFileTx(tx, other, a.id)).toMatchObject({ message: expect.any(String) });
      expect(await deleteReservationFileTx(tx, id, a.id)).toEqual({ ok: true, fileKey: up.key });
      expect(await tx.document.findUnique({ where: { id: a.id } })).toBeNull();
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

  /** สถานที่ + อุปกรณ์ 8 port + คู่สัญญา/สัญญาตัวอย่างที่ใช้เส้นทาง "สนญ." (จุดเดียว ผูกสถานที่นี้) ในทะเบียนเส้นทาง */
  async function portSetup(tx: TX) {
    const site = await tx.site.create({ data: { name: "สฟฟ.ทดสอบจอง port (ตัวอย่าง)", nameKey: `test-rsv-${Date.now()}` } });
    const customer = await tx.customer.create({ data: { companyName: "บริษัท ตัวอย่างจอง port จำกัด" } });
    const contract = await tx.contract.create({ data: { contractNo: `ทดสอบ-RSV-${Date.now()}`, customerId: customer.id } });
    const rev = await tx.contractRevision.create({ data: { contractId: contract.id, revisionNo: 0, revisionType: "ORIGINAL" } });
    const phase = await tx.revisionPhase.create({ data: { revisionId: rev.id, phaseNo: 1, monthlyTotal: "4115" } });
    const route = await tx.bandwidthRoute.create({ data: { origin: "สนญ. (ทดสอบจอง)", originSiteId: site.id }, select: { id: true } });
    await tx.serviceLineItem.create({ data: { phaseId: phase.id, lineNo: 1, serviceType: "BANDWIDTH", bandwidthRouteId: route.id, origin: "สนญ.", destination: null, quantity: "2", quantityUnit: "MBPS", monthlyAmount: "4115" } });
    const dev = await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ROUTER", name: "อุปกรณ์ทดสอบ (ตัวอย่าง)", portCount: 8, createdBy: "test-kbt" }, select: { id: true } });
    const port = (n: number) => tx.bandwidthPort.findFirstOrThrow({ where: { deviceId: dev.id, portNo: n } });
    const reserve = async (numbers: number[]) => {
      const res = await createPortReservationTx(tx, dev.id, numbers, input, "test-kbt");
      if (!("ok" in res)) throw new Error("จอง port ไม่สำเร็จ");
      return res.id;
    };
    const status = async (id: string) => (await tx.reservation.findUniqueOrThrow({ where: { id } })).status;
    return { dev: dev.id, site, customer, contract, route, port, reserve, status };
  }
  const line = (f: { route: { id: string }; contract: { id: string } }) => ({ routeId: f.route.id, contractId: f.contract.id });

  it("จอง port 3,4: reservationId เดียว contractId null owner ตาม portOwnerOf; จอง port 3 ซ้ำ/นอกช่วง → error ไม่เปลี่ยนอะไร", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const id = await f.reserve([3, 4]);
      for (const n of [3, 4]) expect(await f.port(n)).toMatchObject({ reservationId: id, contractId: null, ownerType: "PEA", ownerName: input.orgName, ownerCustomerId: null, updatedBy: "test-kbt", note: input.reason });
      expect(await tx.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ kind: "BANDWIDTH", status: "OPEN" });

      const before = await tx.reservation.count();
      expect(await createPortReservationTx(tx, f.dev, [2, 3], input, "test-kbt")).toEqual({ errors: { ports: "port 3 ไม่ว่าง" } });
      expect(await createPortReservationTx(tx, f.dev, [9], input, "test-kbt")).toMatchObject({ errors: { ports: expect.any(String) } });
      expect(await createPortReservationTx(tx, "no-such", [1], input, "test-kbt")).toMatchObject({ message: expect.any(String) });
      expect(await createPortReservationTx(tx, f.dev, [1], { ...input, orgKind: "EXTERNAL", customerId: "no-such" }, "test-kbt")).toEqual({ errors: { customerId: "ไม่พบคู่สัญญานี้" } });
      expect(await tx.reservation.count()).toBe(before);
      expect(await tx.bandwidthPort.count({ where: { deviceId: f.dev } })).toBe(2);

      const ext = await createPortReservationTx(tx, f.dev, [5], { ...input, orgKind: "EXTERNAL", customerId: f.customer.id }, "test-kbt");
      expect(ext).toMatchObject({ ok: true });
      expect(await f.port(5)).toMatchObject({ ownerType: "CUSTOMER", ownerCustomerId: f.customer.id, ownerName: null });
    });
  });

  it("race: จอง port ที่ tx อื่นเพิ่งจองไป (อ่านได้ว่ายังว่าง) → ReservationConflict 'port N ไม่ว่าง'", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const winner = await f.reserve([3]);
      const before = await tx.reservation.count();
      const stale = staleTx(tx, "bandwidthPort", "findMany", async () => []);
      const err = await inSavepoint(tx, () => createPortReservationTx(stale, f.dev, [2, 3], input, "test-kbt"));
      expect(err).toBeInstanceOf(ReservationConflict);
      expect((err as Error).message).toBe("port 3 ไม่ว่าง");
      expect(await f.port(3)).toMatchObject({ reservationId: winner });
      expect(await tx.bandwidthPort.count({ where: { deviceId: f.dev } })).toBe(1);
      expect(await tx.reservation.count()).toBe(before);
    });
  });

  it("movePortTx ย้าย port ที่จอง: reservationId ติดไปด้วย", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const id = await f.reserve([3]);
      expect(await movePortTx(tx, f.dev, 3, 6)).toEqual({ ok: true });
      expect(await f.port(6)).toMatchObject({ reservationId: id, contractId: null });
      expect(await tx.bandwidthPort.count({ where: { deviceId: f.dev, portNo: 3 } })).toBe(0);
    });
  });

  it("setPortTx บน port ที่จองไว้: ตั้งผู้ใช้งานแบบไม่ผูกสัญญายัง OPEN; ผูกสัญญา → การจอง LINKED + contractId", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const id = await f.reserve([3]);
      const peaInput = { status: "IN_USE", ownerType: "PEA", ownerCustomerId: null, ownerName: "หน่วยงานตัวอย่าง", contractId: null, routeId: null, serviceType: null, serviceTypeOther: null, note: null } as const;
      expect(await setPortTx(tx, f.dev, 3, peaInput, "test-kbt")).toEqual({ ok: true });
      expect(await f.port(3)).toMatchObject({ reservationId: id, contractId: null });
      expect(await f.status(id)).toBe("OPEN");

      const bound = { ...peaInput, ownerType: "CUSTOMER", ownerCustomerId: f.customer.id, ownerName: null, contractId: f.contract.id, routeId: f.route.id } as const;
      expect(await setPortTx(tx, f.dev, 3, bound, "test-kbt")).toEqual({ ok: true });
      expect(await f.port(3)).toMatchObject({ reservationId: id, contractId: f.contract.id });
      expect(await tx.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "LINKED", contractId: f.contract.id });
    });
  });

  it("clearPortTx บน port ที่จองไว้: ลบแถว; port สุดท้าย → การจอง CANCELLED", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const id = await f.reserve([3, 4]);
      expect(await clearPortTx(tx, f.dev, 3)).toEqual({ ok: true });
      expect(await f.status(id)).toBe("OPEN");
      expect(await clearPortTx(tx, f.dev, 4)).toEqual({ ok: true });
      expect(await tx.bandwidthPort.count({ where: { deviceId: f.dev } })).toBe(0);
      expect(await f.status(id)).toBe("CANCELLED");
    });
  });

  it("movePortTx sync การจองหลังย้าย (สถานะค้างผิดถูกคำนวณใหม่)", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const id = await f.reserve([3]);
      await tx.reservation.update({ where: { id }, data: { status: "CANCELLED" } });
      expect(await movePortTx(tx, f.dev, 3, 6)).toEqual({ ok: true });
      expect(await f.status(id)).toBe("OPEN");
    });
  });

  it("bindPortTx: ผูก port ที่จองกับเส้นทางของสัญญา → CUSTOMER + contractId + routeId + การจอง LINKED; port ไม่ได้จอง/ผูกแล้ว/สัญญาไม่ใช้เส้นทาง/อุปกรณ์ไม่ได้อยู่ที่ปลาย → error", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const id = await f.reserve([3, 4]);
      await tx.reservation.update({ where: { id }, data: { orgKind: "EXTERNAL" } });
      expect(await confirmReservationTx(tx, id, "test-tech")).toEqual({ ok: true });
      expect(await bindPortTx(tx, f.dev, 5, line(f), "test-kbt")).toEqual({ message: "port นี้ไม่ได้จองไว้" });
      const other = await tx.bandwidthRoute.create({ data: { origin: "เส้นทางอื่น (ทดสอบจอง)", originSiteId: f.site.id }, select: { id: true } });
      expect(await bindPortTx(tx, f.dev, 3, { ...line(f), routeId: other.id }, "test-kbt")).toHaveProperty("errors.contractId");
      // อุปกรณ์ไม่ได้อยู่ที่สถานที่ต้นทาง/ปลายทางที่ผูกของเส้นทาง
      const away = await tx.site.create({ data: { name: "สฟฟ.ทดสอบอื่น (ตัวอย่าง)", nameKey: `test-rsv-away-${Date.now()}` } });
      await tx.bandwidthRoute.update({ where: { id: f.route.id }, data: { originSiteId: away.id } });
      expect(await bindPortTx(tx, f.dev, 3, line(f), "test-kbt")).toHaveProperty("errors.deviceId");
      await tx.bandwidthRoute.update({ where: { id: f.route.id }, data: { originSiteId: f.site.id } });
      expect(await f.port(3)).toMatchObject({ contractId: null, ownerType: "PEA" });

      expect(await bindPortTx(tx, f.dev, 3, line(f), "test-tech")).toEqual({ ok: true });
      expect(await f.port(3)).toMatchObject({ ownerType: "CUSTOMER", ownerCustomerId: f.customer.id, ownerName: null, contractId: f.contract.id, routeId: f.route.id, lineOrigin: null, lineDestination: null, reservationId: id, updatedBy: "test-tech" });
      expect(await tx.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "CONFIRMED", contractId: f.contract.id });
      expect(await bindPortTx(tx, f.dev, 3, line(f), "test-kbt")).toEqual({ message: "port นี้ไม่ได้จองไว้" });

      expect(await bindPortTx(tx, f.dev, 4, line(f), "test-kbt")).toEqual({ ok: true });
      expect(await f.status(id)).toBe("LINKED");
    });
  });

  it("releaseItemTx ปล่อย port ที่จอง → ลบแถว; port สุดท้าย → CANCELLED", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const id = await f.reserve([3, 4]);
      expect(await releaseItemTx(tx, id, (await f.port(3)).id)).toEqual({ ok: true });
      expect(await tx.bandwidthPort.count({ where: { deviceId: f.dev, portNo: 3 } })).toBe(0);
      expect(await f.status(id)).toBe("OPEN");
      expect(await releaseItemTx(tx, id, (await f.port(4)).id)).toEqual({ ok: true });
      expect(await f.status(id)).toBe("CANCELLED");
    });
  });

  it("ลบสัญญา: port ที่จองแล้วผูกสัญญาถูกตัดสัญญา → ใบกลับเป็นยืนยันแล้วรอผูก (CONFIRMED) + contractId ว่าง", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const id = await f.reserve([3]);
      await tx.reservation.update({ where: { id }, data: { orgKind: "EXTERNAL" } });
      expect(await confirmReservationTx(tx, id, "test-tech")).toEqual({ ok: true });
      await bindPortTx(tx, f.dev, 3, line(f), "test-kbt");
      expect(await f.status(id)).toBe("LINKED");
      await deleteContractsTx(tx, [f.contract.id]);
      expect(await f.port(3)).toMatchObject({ reservationId: id, contractId: null });
      expect(await tx.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "CONFIRMED", contractId: null });
    });
  });

  it("ลบคู่สัญญา: port ของคู่สัญญาถูกลบ → การจองที่เคยผูกแล้วยัง LINKED (สัญญาถูกลบ → contractId ว่างตาม FK)", async () => {
    await rolledBack(async (tx) => {
      const f = await portSetup(tx);
      const id = await f.reserve([3]);
      await tx.reservation.update({ where: { id }, data: { orgKind: "EXTERNAL" } });
      expect(await confirmReservationTx(tx, id, "test-tech")).toEqual({ ok: true });
      await bindPortTx(tx, f.dev, 3, line(f), "test-kbt");
      await deleteContractsTx(tx, [f.contract.id], f.customer.id);
      expect(await tx.bandwidthPort.count({ where: { deviceId: f.dev } })).toBe(0);
      expect(await tx.reservation.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: "LINKED", contractId: null });
      expect(await reservationIdsOfPortsTx(tx, { deviceId: f.dev })).toEqual([]);
    });
  });
  // ───────── การยืนยันโดย กบข. (Task 2) ─────────
  const ext = (customerId: string | null = null): ReservationInput => ({ ...input, orgKind: "EXTERNAL", orgName: "บริษัท ตัวอย่างยืนยัน จำกัด", customerId });
  async function reserveAs(tx: TX, segmentId: string, numbers: number[], i: ReservationInput) {
    const res = await createCoreReservationTx(tx, segmentId, numbers, i, "test-kbt");
    if (!("ok" in res)) throw new Error("จองไม่สำเร็จ");
    return res.id;
  }
  const rsv = (tx: TX, id: string) => tx.reservation.findUniqueOrThrow({ where: { id } });

  it("ยืนยันใบภายนอก: core เป็นใช้งานไม่มีสัญญา คงการจอง/ชื่อหน่วยงาน/เหตุผล ใบ CONFIRMED", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const id = await reserveAs(tx, segmentId, [3, 4], ext());
      expect(await confirmReservationTx(tx, id, "test-tech")).toEqual({ ok: true });
      for (const n of [3, 4])
        expect(await core(n)).toMatchObject({ status: "IN_USE", serviceLineItemId: null, reservationId: id, usedBy: "บริษัท ตัวอย่างยืนยัน จำกัด", statusReason: input.reason });
      expect(await rsv(tx, id)).toMatchObject({ status: "CONFIRMED", confirmedBy: "test-tech", confirmedAt: expect.any(Date) });
    });
  });

  it("ยืนยันใบภายใน: core เป็น กฟภ.ใช้เอง ล้างการจอง ใบ CONFIRMED และ กบท. ตั้งสถานะต่อได้", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const id = await reserve([5]);
      expect(await confirmReservationTx(tx, id, "test-tech")).toEqual({ ok: true });
      expect(await core(5)).toMatchObject({ status: "PEA_INTERNAL", reservationId: null, usedBy: input.orgName, statusReason: input.reason });
      expect(await rsv(tx, id)).toMatchObject({ status: "CONFIRMED" });
      expect(await setCoreStatusTx(tx, segmentId, 5, { status: "FREE", statusReason: null, usedBy: null })).toEqual({ ok: true });
      expect(await rsv(tx, id)).toMatchObject({ status: "CONFIRMED" });
    });
  });

  it("ยืนยันซ้ำ / ยืนยันใบที่ยกเลิกแล้ว → ข้อความ ไม่เปลี่ยนอะไร", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const id = await reserveAs(tx, segmentId, [3], ext());
      expect(await confirmReservationTx(tx, id, "test-tech")).toEqual({ ok: true });
      expect(await confirmReservationTx(tx, id, "test-tech")).toMatchObject({ message: expect.any(String) });
      expect(await core(3)).toMatchObject({ status: "IN_USE", reservationId: id });
      const gone = await reserve([6]);
      expect(await cancelReservationTx(tx, gone)).toEqual({ ok: true });
      expect(await confirmReservationTx(tx, gone, "test-tech")).toMatchObject({ message: expect.any(String) });
      expect(await rsv(tx, gone)).toMatchObject({ status: "CANCELLED", confirmedAt: null });
    });
  });

  it("race: core ของใบถูกปล่อยไประหว่างยืนยัน → ReservationConflict ใบยังรอยืนยัน", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const id = await reserveAs(tx, segmentId, [7, 8], ext());
      const snapshot = await tx.coreAssignment.findMany({ where: { reservationId: id }, select: { id: true } });
      expect(await releaseItemTx(tx, id, (await core(8)).id)).toEqual({ ok: true });
      const stale = staleTx(tx, "coreAssignment", "findMany", async () => snapshot);
      const err = await inSavepoint(tx, () => confirmReservationTx(stale, id, "test-tech"));
      expect(err).toBeInstanceOf(ReservationConflict);
      expect(await core(7)).toMatchObject({ status: "RESERVED", reservationId: id });
      expect(await rsv(tx, id)).toMatchObject({ status: "OPEN", confirmedAt: null });
    });
  });

  it("ไม่รับ: คืน core เป็นว่าง เก็บเหตุผล ใบ CANCELLED; เหตุผลว่าง/ใบยืนยันแล้ว → ปฏิเสธ", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const id = await reserve([2, 3]);
      expect(await rejectReservationTx(tx, id, "   ")).toMatchObject({ message: expect.any(String) });
      expect(await core(2)).toMatchObject({ status: "RESERVED", reservationId: id });
      expect(await rejectReservationTx(tx, id, "core ชำรุด (ตัวอย่าง)")).toEqual({ ok: true });
      for (const n of [2, 3]) expect(await core(n)).toMatchObject({ status: "FREE", reservationId: null, usedBy: null, statusReason: null });
      expect(await rsv(tx, id)).toMatchObject({ status: "CANCELLED", decisionNote: "core ชำรุด (ตัวอย่าง)" });
      const done = await reserveAs(tx, segmentId, [9], ext());
      expect(await confirmReservationTx(tx, done, "test-tech")).toEqual({ ok: true });
      expect(await rejectReservationTx(tx, done, "ไม่ใช้แล้ว")).toMatchObject({ message: expect.any(String) });
      expect(await core(9)).toMatchObject({ status: "IN_USE", reservationId: done });
    });
  });

  it("ยกเลิกใบภายนอกที่ยืนยันแล้วซึ่งบางแกนผูกสัญญาไปแล้ว → คืนเฉพาะที่ไม่ผูก ใบ LINKED", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const id = await reserveAs(tx, segmentId, [4, 5, 6], ext());
      expect(await confirmReservationTx(tx, id, "test-tech")).toEqual({ ok: true });
      const customer = await tx.customer.create({ data: { companyName: "บริษัท ตัวอย่างผูกบางส่วน จำกัด" } });
      const contract = await tx.contract.create({ data: { contractNo: `ทดสอบ-RSV-CONF-${Date.now()}`, customerId: customer.id } });
      const rev = await tx.contractRevision.create({ data: { contractId: contract.id, revisionNo: 0, revisionType: "ORIGINAL" } });
      const phase = await tx.revisionPhase.create({ data: { revisionId: rev.id, phaseNo: 1, monthlyTotal: "1000" } });
      const line = await tx.serviceLineItem.create({
        data: { phaseId: phase.id, lineNo: 1, serviceType: "DARK_FIBER", fiberSegmentId: segmentId, origin: "จุดทดสอบ", quantity: "1", quantityUnit: "CORE", monthlyAmount: "1000" },
      });
      await tx.coreAssignment.update({ where: { id: (await core(4)).id }, data: { serviceLineItemId: line.id, statusReason: null, usedBy: null } });
      expect(await cancelReservationTx(tx, id)).toEqual({ ok: true });
      expect(await core(4)).toMatchObject({ status: "IN_USE", serviceLineItemId: line.id, reservationId: id });
      for (const n of [5, 6]) expect(await core(n)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await rsv(tx, id)).toMatchObject({ status: "LINKED", contractId: contract.id });
    });
  });

  it("ใบยืนยันแล้ว: แก้ไข/ยกเลิกจองบางแกนได้ แต่ย้ายเลขไม่ได้", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const id = await reserveAs(tx, segmentId, [10, 11], ext());
      expect(await confirmReservationTx(tx, id, "test-tech")).toEqual({ ok: true });
      expect(await moveReservedCoreTx(tx, segmentId, 10, 1)).toMatchObject({ message: "ย้ายเลขได้เฉพาะการจองที่รอยืนยัน" });
      expect(await updateReservationTx(tx, id, { ...ext(), reason: "เหตุผลใหม่ (ตัวอย่าง)" }, [(await core(11)).id])).toEqual({ ok: true });
      expect(await core(10)).toMatchObject({ status: "IN_USE", reservationId: id, statusReason: "เหตุผลใหม่ (ตัวอย่าง)" });
      expect(await core(11)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await rsv(tx, id)).toMatchObject({ status: "CONFIRMED" });
    });
  });

  it("port: ยืนยันภายนอกคงแถว / ยืนยันภายในล้างการจอง / ผูกใบที่ยังไม่ยืนยันไม่ได้ / ไม่รับลบแถว", async () => {
    await rolledBack(async (tx) => {
      const site = await tx.site.create({ data: { name: "สฟฟ.ทดสอบยืนยัน (ตัวอย่าง)", nameKey: `test-rsv-conf-${Date.now()}` } });
      const dev = await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ROUTER", name: "อุปกรณ์ทดสอบยืนยัน (ตัวอย่าง)", portCount: 8, createdBy: "test-kbt" }, select: { id: true } });
      const port = (n: number) => tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId: dev.id, portNo: n } } });
      const mk = async (n: number[], i: ReservationInput) => {
        const r = await createPortReservationTx(tx, dev.id, n, i, "test-kbt");
        if (!("ok" in r)) throw new Error("จอง port ไม่สำเร็จ");
        return r.id;
      };
      const a = await mk([1], ext());
      expect(await bindPortTx(tx, dev.id, 1, { routeId: "ไม่มีจริง", contractId: "ไม่มีจริง" }, "test-kbt")).toMatchObject({ message: "การจองนี้ยังไม่ได้รับการยืนยันจาก กบข." });
      expect(await confirmReservationTx(tx, a, "test-tech")).toEqual({ ok: true });
      expect(await port(1)).toMatchObject({ reservationId: a, contractId: null, ownerType: "OTHER" });
      expect(await rsv(tx, a)).toMatchObject({ status: "CONFIRMED" });
      const b = await mk([2], input);
      expect(await confirmReservationTx(tx, b, "test-tech")).toEqual({ ok: true });
      expect(await port(2)).toMatchObject({ reservationId: null, ownerType: "PEA" });
      expect(await rsv(tx, b)).toMatchObject({ status: "CONFIRMED" });
      const c = await mk([3], ext());
      expect(await rejectReservationTx(tx, c, "port เสีย (ตัวอย่าง)")).toEqual({ ok: true });
      expect(await port(3)).toBeNull();
      expect(await rsv(tx, c)).toMatchObject({ status: "CANCELLED", decisionNote: "port เสีย (ตัวอย่าง)" });
    });
  });

  it("race: ยืนยัน/ไม่รับซ้อนกัน (อ่านใบได้ค่าเก่าว่ายังรอยืนยัน) → คนที่สองได้ข้อความ ไม่เขียนทับ", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const staleOpen = () =>
        staleTx(tx, "reservation", "findUnique", async (_args, real) => ({ ...((await real()) as object), status: "OPEN", confirmedAt: null, decisionNote: null }));

      // port ล้วน: ยืนยันซ้อน (ไม่มี core ให้ตรวจจำนวน)
      const site = await tx.site.create({ data: { name: "สฟฟ.ทดสอบยืนยันซ้อน (ตัวอย่าง)", nameKey: `test-rsv-race-${Date.now()}` } });
      const dev = await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ROUTER", name: "อุปกรณ์ทดสอบซ้อน (ตัวอย่าง)", portCount: 8, createdBy: "test-kbt" }, select: { id: true } });
      const pr = await createPortReservationTx(tx, dev.id, [1], ext(), "test-kbt");
      if (!("ok" in pr)) throw new Error("จอง port ไม่สำเร็จ");
      expect(await confirmReservationTx(tx, pr.id, "tech-a")).toEqual({ ok: true });
      expect(await confirmReservationTx(staleOpen(), pr.id, "tech-b")).toMatchObject({ message: expect.any(String) });
      expect(await rsv(tx, pr.id)).toMatchObject({ status: "CONFIRMED", confirmedBy: "tech-a" });

      // ยืนยันก่อน แล้วไม่รับซ้อน → ไม่มีเหตุผลค้างบนใบที่ใช้งานจริง
      const a = await reserveAs(tx, segmentId, [2], ext());
      expect(await confirmReservationTx(tx, a, "tech-a")).toEqual({ ok: true });
      expect(await rejectReservationTx(staleOpen(), a, "ไม่รับ (ซ้อน)")).toMatchObject({ message: expect.any(String) });
      expect(await rsv(tx, a)).toMatchObject({ status: "CONFIRMED", decisionNote: null });
      expect(await core(2)).toMatchObject({ status: "IN_USE", reservationId: a });

      // ยกเลิกก่อน แล้วยืนยันซ้อน → ใบยังยกเลิก ไม่ได้ confirmedAt
      const b = await reserveAs(tx, segmentId, [3], { ...input });
      expect(await cancelReservationTx(tx, b)).toEqual({ ok: true });
      expect(await confirmReservationTx(staleOpen(), b, "tech-a")).toMatchObject({ message: expect.any(String) });
      expect(await rsv(tx, b)).toMatchObject({ status: "CANCELLED", confirmedAt: null });
    });
  });

  // ───────── พบการใช้งานอยู่แล้ว (observed) ─────────
  const obs = { observed: true } as const;

  it("observed core: ใช้งานทันที ไม่มีรายการบริการ คงการจอง/ชื่อหน่วยงาน/เหตุผล ใบ CONFIRMED + observed", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const res = await createCoreReservationTx(tx, segmentId, [3, 4], ext(), "test-tech", obs);
      if (!("ok" in res)) throw new Error("บันทึกไม่สำเร็จ");
      for (const n of [3, 4]) expect(await core(n)).toMatchObject({ status: "IN_USE", serviceLineItemId: null, reservationId: res.id, usedBy: "บริษัท ตัวอย่างยืนยัน จำกัด", statusReason: input.reason });
      expect(await rsv(tx, res.id)).toMatchObject({ status: "CONFIRMED", observed: true, confirmedBy: "test-tech", confirmedAt: expect.any(Date) });
    });
  });

  it("observed ด้วยหน่วยงานภายใน → ปฏิเสธ ไม่เกิดใบและ core ไม่เปลี่ยน", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const before = await tx.reservation.count();
      expect(await createCoreReservationTx(tx, segmentId, [3], input, "test-tech", obs)).toEqual({ errors: { orgKind: "บันทึกการใช้งานได้เฉพาะหน่วยงานภายนอก" } });
      expect(await core(3)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await tx.reservation.count()).toBe(before);
    });
  });

  it("observed บน core ที่ใบจองถืออยู่ (รอยืนยัน) → core N ไม่ว่าง ไม่เขียนทับ", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const waiting = await reserve([5]);
      expect(await createCoreReservationTx(tx, segmentId, [5], ext(), "test-tech", obs)).toEqual({ errors: { cores: "core 5 ไม่ว่าง" } });
      expect(await core(5)).toMatchObject({ status: "RESERVED", reservationId: waiting });
    });
  });

  it("จอง/observed ทับ core ที่ตั้งเป็นชำรุด/กฟภ.ใช้เอง ได้ (เหตุผล/ผู้ใช้งานเดิมถูกแทนที่); ยกเลิกแล้วกลับเป็นว่าง", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      expect(await setCoreStatusTx(tx, segmentId, 6, { status: "FAULTY", statusReason: "ชำรุด (ตัวอย่าง)", usedBy: null })).toEqual({ ok: true });
      expect(await setCoreStatusTx(tx, segmentId, 7, { status: "PEA_INTERNAL", statusReason: "ใช้สื่อสาร (ตัวอย่าง)", usedBy: "กฟจ.ตัวอย่าง" })).toEqual({ ok: true });

      const reserved = await createCoreReservationTx(tx, segmentId, [6], input, "test-kbt");
      if (!("ok" in reserved)) throw new Error("จองไม่สำเร็จ");
      expect(await core(6)).toMatchObject({ status: "RESERVED", reservationId: reserved.id, usedBy: input.orgName, statusReason: input.reason });

      const seen = await createCoreReservationTx(tx, segmentId, [7], ext(), "test-tech", obs);
      if (!("ok" in seen)) throw new Error("บันทึกไม่สำเร็จ");
      expect(await core(7)).toMatchObject({ status: "IN_USE", reservationId: seen.id, usedBy: "บริษัท ตัวอย่างยืนยัน จำกัด", serviceLineItemId: null });

      expect(await cancelReservationTx(tx, reserved.id)).toEqual({ ok: true });
      expect(await core(6)).toMatchObject({ status: "FREE", reservationId: null, usedBy: null, statusReason: null });
    });
  });

  it("race: observed core ที่ tx อื่นแย่งไปแล้ว (อ่านได้ค่าเก่าว่าง) → ReservationConflict ไม่เกิดใบ", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core, reserve } = await setup(tx);
      const winner = await reserve([7]);
      const snapshot = (await tx.coreAssignment.findMany({ where: { segmentId }, select: { id: true, coreNumber: true, status: true, serviceLineItemId: true, reservationId: true } })).map((r) =>
        r.coreNumber === 7 ? { ...r, status: "FREE" as const, reservationId: null } : r,
      );
      const before = await tx.reservation.count();
      const stale = staleTx(tx, "coreAssignment", "findMany", async () => snapshot);
      const err = await inSavepoint(tx, () => createCoreReservationTx(stale, segmentId, [8, 7], ext(), "test-tech", obs));
      expect(err).toBeInstanceOf(ReservationConflict);
      expect(await core(7)).toMatchObject({ status: "RESERVED", reservationId: winner });
      expect(await core(8)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await tx.reservation.count()).toBe(before);
    });
  });

  it("observed port: แถวคงอยู่ เจ้าของ OTHER/CUSTOMER มีการจอง ใบ CONFIRMED; ภายในถูกปฏิเสธ", async () => {
    await rolledBack(async (tx) => {
      const site = await tx.site.create({ data: { name: "สฟฟ.ทดสอบพบใช้งาน (ตัวอย่าง)", nameKey: `test-rsv-obs-${Date.now()}` } });
      const dev = await tx.bandwidthDevice.create({ data: { siteId: site.id, kind: "ROUTER", name: "อุปกรณ์ทดสอบพบใช้งาน (ตัวอย่าง)", portCount: 8, createdBy: "test-kbt" }, select: { id: true } });
      const res = await createPortReservationTx(tx, dev.id, [2], ext(), "test-tech", obs);
      if (!("ok" in res)) throw new Error("บันทึก port ไม่สำเร็จ");
      expect(await tx.bandwidthPort.findUnique({ where: { deviceId_portNo: { deviceId: dev.id, portNo: 2 } } })).toMatchObject({ reservationId: res.id, contractId: null, ownerType: "OTHER", ownerName: "บริษัท ตัวอย่างยืนยัน จำกัด" });
      expect(await rsv(tx, res.id)).toMatchObject({ status: "CONFIRMED", observed: true, confirmedBy: "test-tech" });
      expect(await createPortReservationTx(tx, dev.id, [3], input, "test-tech", obs)).toEqual({ errors: { orgKind: "บันทึกการใช้งานได้เฉพาะหน่วยงานภายนอก" } });
      expect(await tx.bandwidthPort.count({ where: { deviceId: dev.id, portNo: 3 } })).toBe(0);
    });
  });

  it("ยกเลิกใบ observed ที่ core 1 ใน 3 ผูกสัญญาไปแล้ว → คืนเฉพาะที่ไม่ผูก ใบ LINKED", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const res = await createCoreReservationTx(tx, segmentId, [4, 5, 6], ext(), "test-tech", obs);
      if (!("ok" in res)) throw new Error("บันทึกไม่สำเร็จ");
      const customer = await tx.customer.create({ data: { companyName: "บริษัท ตัวอย่างผูกบางส่วน (observed) จำกัด" } });
      const contract = await tx.contract.create({ data: { contractNo: `ทดสอบ-RSV-OBS-${Date.now()}`, customerId: customer.id } });
      const rev = await tx.contractRevision.create({ data: { contractId: contract.id, revisionNo: 0, revisionType: "ORIGINAL" } });
      const phase = await tx.revisionPhase.create({ data: { revisionId: rev.id, phaseNo: 1, monthlyTotal: "1000" } });
      const line = await tx.serviceLineItem.create({
        data: { phaseId: phase.id, lineNo: 1, serviceType: "DARK_FIBER", fiberSegmentId: segmentId, origin: "จุดทดสอบ", quantity: "1", quantityUnit: "CORE", monthlyAmount: "1000" },
      });
      await tx.coreAssignment.update({ where: { id: (await core(4)).id }, data: { serviceLineItemId: line.id, statusReason: null, usedBy: null } });
      expect(await cancelReservationTx(tx, res.id)).toEqual({ ok: true });
      expect(await core(4)).toMatchObject({ status: "IN_USE", serviceLineItemId: line.id, reservationId: res.id });
      for (const n of [5, 6]) expect(await core(n)).toMatchObject({ status: "FREE", reservationId: null });
      expect(await rsv(tx, res.id)).toMatchObject({ status: "LINKED", contractId: contract.id });
    });
  });

  it("แก้ไขใบที่ยืนยันแล้ว/พบใช้งานอยู่แล้ว: เปลี่ยนเป็นหน่วยงานภายในไม่ได้ (core ใช้งานจะค้างไม่มีสัญญา); ใบรอยืนยันเปลี่ยนได้", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const seen = await createCoreReservationTx(tx, segmentId, [3], ext(), "test-tech", { observed: true });
      if (!("ok" in seen)) throw new Error("บันทึกไม่สำเร็จ");
      const msg = { errors: { orgKind: "ใบที่ยืนยันแล้วเปลี่ยนประเภทหน่วยงานไม่ได้ — ยกเลิกแล้วบันทึกใหม่" } };
      expect(await updateReservationTx(tx, seen.id, input)).toEqual(msg);
      expect(await rsv(tx, seen.id)).toMatchObject({ orgKind: "EXTERNAL", status: "CONFIRMED" });
      expect(await core(3)).toMatchObject({ status: "IN_USE", reservationId: seen.id });
      // ใบจองภายนอกที่ กบข. ยืนยันแล้ว — ช่องโหว่เดียวกัน
      const booked = await reserveAs(tx, segmentId, [4], ext());
      expect(await confirmReservationTx(tx, booked, "tech-a")).toEqual({ ok: true });
      expect(await updateReservationTx(tx, booked, input)).toEqual(msg);
      // แก้ชนิดเดิม (ภายนอก) ยังได้
      expect(await updateReservationTx(tx, booked, { ...ext(), reason: "แก้เหตุผล (ตัวอย่าง)" })).toEqual({ ok: true });
      // ใบที่ยังรอยืนยัน เปลี่ยนภายใน/ภายนอกได้ตามเดิม
      const waiting = await reserveAs(tx, segmentId, [5], ext());
      expect(await updateReservationTx(tx, waiting, input)).toEqual({ ok: true });
      expect(await rsv(tx, waiting)).toMatchObject({ orgKind: "INTERNAL", status: "OPEN" });
    });
  });

  // ───────── ไม่ต้องทำสัญญา (บริษัทใช้โดยไม่อยู่ในกลุ่มที่ต้องมีสัญญา) ─────────
  it("ไม่ต้องทำสัญญา: ใบภายนอกที่ยืนยันแล้วตั้งได้ (ต้องมีเหตุผล) core/การจองคงเดิม ยกเลิกการยกเว้นได้ ตั้งซ้ำ/ผิดสถานะถูกปฏิเสธ", async () => {
    await rolledBack(async (tx) => {
      const { segmentId, core } = await setup(tx);
      const waiting = await reserveAs(tx, segmentId, [3], ext());
      // รอยืนยัน → ตั้งไม่ได้
      expect(await setNoContractTx(tx, waiting, true, "ใช้งานภายในกลุ่มที่ไม่ต้องมีสัญญา (ตัวอย่าง)")).toMatchObject({ message: expect.any(String) });
      expect(await confirmReservationTx(tx, waiting, "test-tech")).toEqual({ ok: true });

      expect(await setNoContractTx(tx, waiting, true, "   ")).toEqual({ errors: { note: "ระบุเหตุผลที่ไม่ต้องทำสัญญา" } });
      expect(await rsv(tx, waiting)).toMatchObject({ noContract: false, noContractReason: null });

      expect(await setNoContractTx(tx, waiting, true, " ใช้งานภายในกลุ่มที่ไม่ต้องมีสัญญา (ตัวอย่าง) ")).toEqual({ ok: true });
      expect(await rsv(tx, waiting)).toMatchObject({ status: "CONFIRMED", noContract: true, noContractReason: "ใช้งานภายในกลุ่มที่ไม่ต้องมีสัญญา (ตัวอย่าง)" });
      expect(await core(3)).toMatchObject({ status: "IN_USE", serviceLineItemId: null, reservationId: waiting });
      expect(await tx.auditLog.count({ where: { entity: "Reservation", entityId: waiting, field: "noContract" } })).toBe(1);

      expect(await setNoContractTx(tx, waiting, true, "ซ้ำ")).toMatchObject({ message: expect.any(String) });
      expect(await setNoContractTx(tx, waiting, false, "")).toEqual({ ok: true });
      expect(await rsv(tx, waiting)).toMatchObject({ noContract: false, noContractReason: null });
      expect(await setNoContractTx(tx, waiting, false, "")).toMatchObject({ message: expect.any(String) });

      // ใบภายใน/ไม่พบใบ → ปฏิเสธ
      const internal = await reserveAs(tx, segmentId, [4], input);
      expect(await confirmReservationTx(tx, internal, "test-tech")).toEqual({ ok: true });
      expect(await setNoContractTx(tx, internal, true, "ทดสอบ")).toMatchObject({ message: expect.any(String) });
      expect(await setNoContractTx(tx, "no-such", true, "ทดสอบ")).toMatchObject({ message: expect.any(String) });
    });
  });
});
