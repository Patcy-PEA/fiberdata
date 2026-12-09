/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 * ท่อร้อยสายฝั่งสัญญา: จับคู่/สร้างจุด, รอระบุตามจำนวนท่อย่อย, ลด, ยกเลิก/กลับมาใช้งาน, ลบฉบับ/ลบสัญญา
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { cancelContractTx, reactivateContractTx } from "@/lib/contracts/cancel";
import { deleteContractsTx } from "@/lib/contracts/delete";
import { createContractTx, deleteRevisionTx, reviseContractTx } from "@/lib/contracts/save";
import { emptyLine, parseHeader, parseRevision, type LineDraft } from "@/lib/contracts/validate";
import { db, type TX } from "@/lib/db";
import { createRouteTx } from "./save";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const TODAY = "2026-11-10";
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

const conduit = (o: Partial<LineDraft>): LineDraft => ({ ...emptyLine("CONDUIT"), origin: "จุดท่อทดสอบ (ตัวอย่าง) ก", distanceKm: "0.5", quantity: "2", ...o });
const rev = (type: "ORIGINAL" | "AMENDMENT", start: string, lines: LineDraft[]) => {
  const r = parseRevision({ revisionType: type, signedDate: "01/10/2569", documentRefs: "", note: "", guaranteeAmount: "", phases: [{ effectiveStart: start, effectiveEnd: "30/09/2572", lines }] });
  return r;
};
const header = (customerId: string) => {
  const h = parseHeader({ contractNo: "บ.9993/2569", customerId, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
  if (!h.ok) throw new Error("parse failed");
  return h.data;
};

async function rolledBack(fn: (tx: TX, customerId: string) => Promise<void>) {
  const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
  await expect(
    auditedTransaction(kbt, async (tx) => {
      await fn(tx, customer.id);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

const create = async (tx: TX, customerId: string, lines: LineDraft[]) => {
  const r = rev("ORIGINAL", "01/10/2569", lines);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  const out = await createContractTx(tx, header(customerId), r.data, TODAY);
  if (!("id" in out)) throw new Error(JSON.stringify(out));
  return out.id;
};
const bookings = (tx: TX, contractId: string) => tx.ductBooking.findMany({ where: { contractId }, orderBy: { id: "asc" } });

describe.skipIf(!reachable)("ท่อร้อยสาย × สัญญา (DB)", () => {
  afterAll(() => db.$disconnect());

  it("จับคู่จุดเดิมตามชื่อ (ไม่สนช่องว่าง/ตัวพิมพ์) → ผูก conduitRouteId และสร้างรอระบุตามจำนวนท่อย่อย", async () => {
    await rolledBack(async (tx, customerId) => {
      const route = await createRouteTx(tx, { origin: "จุดท่อทดสอบ (ตัวอย่าง) ก", destination: null, distanceKm: "0.050", regionId: null, province: null, district: null, note: null, mainDucts: 1 });
      if (!("ok" in route)) throw new Error("สร้างจุดไม่สำเร็จ");
      const id = await create(tx, customerId, [conduit({ origin: "  จุดท่อทดสอบ (ตัวอย่าง) ก " })]);
      const li = await tx.serviceLineItem.findFirstOrThrow({ where: { phase: { revision: { contractId: id } } } });
      expect(li.conduitRouteId).toBe(route.id);
      const bs = await bookings(tx, id);
      expect(bs).toHaveLength(2);
      expect(bs.every((b) => b.subductId === null && b.routeId === route.id && b.customerId === customerId && b.serviceLineItemId === li.id)).toBe(true);
      expect(await tx.conduitRoute.count({ where: { deletedAt: null, origin: { contains: "จุดท่อทดสอบ (ตัวอย่าง) ก" } } })).toBe(1); // ไม่สร้างซ้ำ
    });
  });

  it("จุดที่ไม่มีในทะเบียน → สร้างจุดใหม่ 1 ท่อใหญ่/3 ท่อย่อย ใช้ km ของแถว; จำนวนเกินที่จุดมี → error ก่อนเขียนอะไร", async () => {
    await rolledBack(async (tx, customerId) => {
      const before = await tx.conduitRoute.count();
      const bad = rev("ORIGINAL", "01/10/2569", [conduit({ quantity: "4" })]);
      if (!bad.ok) throw new Error("parse failed");
      expect(await createContractTx(tx, header(customerId), bad.data, TODAY)).toMatchObject({ errors: { "phases.0.lines.0.quantity": expect.any(String) } });
      expect(await tx.conduitRoute.count()).toBe(before);
      expect(await tx.contract.count({ where: { contractNo: "บ.9993/2569" } })).toBe(0);

      const id = await create(tx, customerId, [conduit({ quantity: "3", destination: "จุดท่อทดสอบ (ตัวอย่าง) ข", distanceKm: "1.25" })]);
      const li = await tx.serviceLineItem.findFirstOrThrow({ where: { phase: { revision: { contractId: id } } }, include: { conduitRoute: { include: { mainDucts: { include: { subDucts: true } } } } } });
      expect(li.conduitRoute?.distanceKm.toString()).toBe("1.25");
      expect(li.conduitRoute?.mainDucts).toHaveLength(1);
      expect(li.conduitRoute?.mainDucts[0].subDucts).toHaveLength(3);
      expect((await bookings(tx, id)).length).toBe(3);
    });
  });

  it("จำนวนท่อย่อยเป็น 0 หรือทศนิยม → ตรวจไม่ผ่านตั้งแต่ parse (ไม่ถึง DB)", () => {
    for (const q of ["0", "1.5", ""]) expect(rev("ORIGINAL", "01/10/2569", [conduit({ quantity: q })]).ok).toBe(false);
  });

  it("แก้ไขลดจำนวน: เก็บท่อย่อยที่ระบุแล้วไว้ ลบรอระบุก่อน; ฉบับใหม่ผูกรายการใหม่", async () => {
    await rolledBack(async (tx, customerId) => {
      const id = await create(tx, customerId, [conduit({})]);
      const [first] = await bookings(tx, id);
      const sub = await tx.subDuct.findFirstOrThrow({ where: { mainDuct: { routeId: first.routeId } } });
      await tx.ductBooking.update({ where: { id: first.id }, data: { subductId: sub.id } });
      await tx.subDuct.update({ where: { id: sub.id }, data: { status: "IN_USE" } });

      const r1 = rev("AMENDMENT", "01/01/2570", [conduit({ quantity: "1" })]);
      if (!r1.ok) throw new Error("parse failed");
      expect(await reviseContractTx(tx, id, r1.data, TODAY)).toMatchObject({ revisionNo: 1 });
      const bs = await bookings(tx, id);
      expect(bs.map((b) => b.id)).toEqual([first.id]);
      expect(bs[0].subductId).toBe(sub.id);
      const li = await tx.serviceLineItem.findFirstOrThrow({ where: { phase: { revision: { contractId: id, revisionNo: 1 } } } });
      expect(bs[0].serviceLineItemId).toBe(li.id);

      // ลบฉบับล่าสุด: ฉบับก่อนหน้ากลับมามีผล (2 ท่อย่อย) ไม่ชน FK; ที่ระบุแล้วคงอยู่ ที่ขาดเป็นรอระบุ
      expect(await deleteRevisionTx(tx, id, 1, TODAY)).toMatchObject({ previousNo: 0 });
      const after = await bookings(tx, id);
      expect(after).toHaveLength(2);
      expect(after.filter((b) => b.subductId === sub.id)).toHaveLength(1);
    });
  });

  it("ยกเลิกสัญญา: แถวจองหาย ท่อย่อยที่ไม่เหลือการจอง = ว่าง; กลับมาใช้งาน → รอระบุกลับมา", async () => {
    await rolledBack(async (tx, customerId) => {
      const id = await create(tx, customerId, [conduit({})]);
      const [first] = await bookings(tx, id);
      const sub = await tx.subDuct.findFirstOrThrow({ where: { mainDuct: { routeId: first.routeId } } });
      await tx.ductBooking.update({ where: { id: first.id }, data: { subductId: sub.id } });
      await tx.subDuct.update({ where: { id: sub.id }, data: { status: "IN_USE" } });

      expect(await cancelContractTx(tx, id, "2026-11-01", "หนังสือทดสอบ", TODAY)).toMatchObject({ ok: true, released: true });
      expect(await bookings(tx, id)).toHaveLength(0);
      expect((await tx.subDuct.findUniqueOrThrow({ where: { id: sub.id } })).status).toBe("FREE");

      expect(await reactivateContractTx(tx, id, TODAY)).toEqual({ ok: true });
      const back = await bookings(tx, id);
      expect(back).toHaveLength(2);
      expect(back.every((b) => b.subductId === null)).toBe(true);
    });
  });

  it("ลบสัญญา: ลบแถวรอระบุ (ไม่มีท่อย่อย) ได้ ไม่พัง และไม่เหลือแถวจอง", async () => {
    await rolledBack(async (tx, customerId) => {
      const id = await create(tx, customerId, [conduit({})]);
      const route = (await bookings(tx, id))[0].routeId;
      const out = await deleteContractsTx(tx, [id]);
      expect(out.ductBookings).toBe(2);
      expect(await tx.ductBooking.count({ where: { routeId: route } })).toBe(0);
    });
  });
});
