/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import { attachRouteFileTx, createRouteTx, deleteRouteFileTx, deleteRouteTx, updateRouteFileTx, updateRouteTx } from "./save";
import type { RouteInput } from "./validate";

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

const sample: RouteInput = { origin: "จุดทดสอบ (ตัวอย่าง) ก", destination: null, distanceKm: "0.050", regionId: null, province: "ราชบุรี", district: "บ้านโป่ง", note: null, mainDucts: 2 };

const mk = async (tx: TX, d: RouteInput = sample) => {
  const r = await createRouteTx(tx, d);
  if (!("ok" in r)) throw new Error("สร้างไม่สำเร็จ");
  return r.id;
};

describe.skipIf(!reachable)("ducts save (DB)", () => {
  afterAll(() => db.$disconnect());

  it("สร้างจุด 2 ท่อใหญ่: มีท่อใหญ่ 2 ท่อย่อย 6 หาเขตจากจังหวัด และ audit ครบ", async () => {
    const before = await db.conduitRoute.count();
    await rolledBack(async (tx) => {
      const id = await mk(tx);
      const r = await tx.conduitRoute.findUniqueOrThrow({ where: { id }, include: { region: true, mainDucts: { include: { subDucts: true } } } });
      expect(r.region?.code).toBe("กฟก.3");
      expect(r.destination).toBeNull();
      expect(r.mainDucts.map((m) => m.ductNo).sort()).toEqual([1, 2]);
      expect(r.mainDucts.flatMap((m) => m.subDucts)).toHaveLength(6);
      expect(await tx.auditLog.count({ where: { actor: "test-kbt", entity: "ConduitRoute", entityId: id } })).toBe(1);
      expect(await tx.auditLog.count({ where: { actor: "test-kbt", entity: "SubDuct" } })).toBe(6);
    });
    expect(await db.conduitRoute.count()).toBe(before);
  });

  it("จุดซ้ำ: ต่างแค่ช่องว่าง/ตัวพิมพ์ซ้ำ; A→B กลับทิศซ้ำ; จุดเดียวไม่ซ้ำกับ A→B", async () => {
    await rolledBack(async (tx) => {
      await mk(tx);
      expect(await createRouteTx(tx, { ...sample, origin: `  ${sample.origin.toUpperCase()}  ` })).toMatchObject({ errors: { origin: expect.any(String) } });

      const ab = { ...sample, origin: "จุดทดสอบ (ตัวอย่าง) ก", destination: "จุดทดสอบ (ตัวอย่าง) ข" };
      expect(await createRouteTx(tx, ab)).toMatchObject({ ok: true }); // ไม่ซ้ำกับจุดเดียว "ก"
      expect(await createRouteTx(tx, { ...ab, origin: ab.destination, destination: ab.origin })).toMatchObject({ errors: { destination: expect.any(String) } });
      expect(await createRouteTx(tx, { ...sample, regionId: "no-such-region", origin: "จุดอื่น (ตัวอย่าง)" })).toEqual({ errors: { regionId: "เขตไม่ถูกต้อง" } });
    });
  });

  it("แก้ไข: เพิ่ม/ลดท่อใหญ่; ลดไม่ได้ถ้าการเช่าเกินความจุใหม่ (ไม่ผูกท่อย่อย); ลบได้เมื่อไม่มีใครอ้าง", async () => {
    await rolledBack(async (tx) => {
      const id = await mk(tx, { ...sample, mainDucts: 1 });
      const count = async () => ({ m: await tx.mainDuct.count({ where: { routeId: id } }), s: await tx.subDuct.count({ where: { mainDuct: { routeId: id } } }) });

      expect(await updateRouteTx(tx, id, { ...sample, mainDucts: 2, distanceKm: "0.060" })).toEqual({ ok: true });
      expect(await count()).toEqual({ m: 2, s: 6 });
      expect(await tx.auditLog.count({ where: { entity: "ConduitRoute", entityId: id, field: "distanceKm" } })).toBe(1);

      const customer = await tx.customer.findFirstOrThrow({ select: { id: true } });
      const rent = () => tx.ductBooking.create({ data: { routeId: id, customerId: customer.id, startDate: new Date("2026-01-01T00:00:00Z") } });
      const booked = [await rent(), await rent(), await rent(), await rent()]; // เช่า 4 เกินความจุ 3 ของ 1 ท่อใหญ่
      expect(await updateRouteTx(tx, id, { ...sample, mainDucts: 1 })).toMatchObject({ errors: { mainDucts: expect.any(String) } });
      expect(await count()).toEqual({ m: 2, s: 6 });

      await tx.ductBooking.delete({ where: { id: booked[0].id } });
      expect(await updateRouteTx(tx, id, { ...sample, mainDucts: 1 })).toEqual({ ok: true }); // เหลือเช่า 3 พอดีความจุ
      expect(await count()).toEqual({ m: 1, s: 3 });

      await tx.ductBooking.deleteMany({ where: { routeId: id } });
      expect(await deleteRouteTx(tx, id)).toEqual({ ok: true, hidden: false });
      expect(await tx.conduitRoute.count({ where: { id } })).toBe(0);
    });
  });

  it("ลบจุดที่มีการจองอยู่ → ซ่อน (deletedAt) และแก้ไขไม่ได้อีก", async () => {
    await rolledBack(async (tx) => {
      const id = await mk(tx);
      const customer = await tx.customer.findFirstOrThrow({ select: { id: true } });
      await tx.ductBooking.create({ data: { routeId: id, subductId: null, customerId: customer.id, startDate: new Date("2026-01-01T00:00:00Z") } });
      expect(await deleteRouteTx(tx, id)).toEqual({ ok: true, hidden: true });
      expect((await tx.conduitRoute.findUniqueOrThrow({ where: { id } })).deletedAt).not.toBeNull();
      expect(await updateRouteTx(tx, id, sample)).toMatchObject({ message: expect.any(String) });
      expect(await deleteRouteTx(tx, id)).toMatchObject({ message: expect.any(String) });
    });
  });

  it("ไฟล์แนบ: แนบ/แก้คำอธิบาย/ลบได้; ไฟล์ของจุดอื่นแตะไม่ได้; จุดที่มีไฟล์ถูกซ่อนแทนการลบจริง", async () => {
    const file = { key: "test/ducts-file.pdf", fileName: "แบบแนวท่อ (ตัวอย่าง).pdf", mimeType: "application/pdf", sizeBytes: 1234 };
    await rolledBack(async (tx) => {
      const id = await mk(tx);
      const other = await mk(tx, { ...sample, origin: "จุดทดสอบ (ตัวอย่าง) อื่น" });
      const attached = await attachRouteFileTx(tx, id, file, "แบบแนวท่อ", "test-kbt");
      if (!("ok" in attached)) throw new Error("แนบไม่สำเร็จ");
      expect(await updateRouteFileTx(tx, id, attached.id, "แบบแนวท่อ ฉบับแก้")).toEqual({ ok: true });
      expect((await tx.document.findUniqueOrThrow({ where: { id: attached.id } })).title).toBe("แบบแนวท่อ ฉบับแก้");
      expect(await tx.auditLog.count({ where: { entity: "Document", entityId: attached.id, field: "title" } })).toBe(1);
      expect(await updateRouteFileTx(tx, other, attached.id, "x")).toMatchObject({ message: expect.any(String) });
      expect(await deleteRouteFileTx(tx, other, attached.id)).toMatchObject({ message: expect.any(String) });

      expect(await deleteRouteTx(tx, id)).toEqual({ ok: true, hidden: true }); // มีไฟล์แนบ → ซ่อน
      expect(await attachRouteFileTx(tx, id, { ...file, key: "test/x.pdf" }, null, "test-kbt")).toMatchObject({ message: expect.any(String) }); // จุดที่ซ่อนแล้วแนบไม่ได้
    });
    await rolledBack(async (tx) => {
      const id = await mk(tx);
      const attached = await attachRouteFileTx(tx, id, file, null, "test-kbt");
      if (!("ok" in attached)) throw new Error("แนบไม่สำเร็จ");
      expect(await deleteRouteFileTx(tx, id, attached.id)).toEqual({ ok: true, fileKey: file.key });
      expect(await deleteRouteTx(tx, id)).toEqual({ ok: true, hidden: false }); // ไฟล์ถูกลบแล้ว ไม่มีอะไรอ้าง → ลบจริง
    });
  });
});
