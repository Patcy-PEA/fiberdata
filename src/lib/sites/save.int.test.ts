/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed + migrate แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import { auditedTransaction } from "@/lib/audit";
import { db, type TX } from "@/lib/db";
import {
  addAssetTx,
  attachSiteFileTx,
  createSiteTx,
  dedupeSitesTx,
  deleteAssetTx,
  deleteSiteFileTx,
  markDistinctTx,
  mergeSitesTx,
  siteCustomerIds,
  siteForLineTx,
  updateAssetTx,
  updateMaintenanceTx,
  updateSiteTx,
} from "./save";
import type { SiteInput } from "./validate";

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

const sample: SiteInput = { name: "สถานที่ทดสอบ (ตัวอย่าง) 1", regionId: null, province: "ราชบุรี", district: "บ้านโป่ง", mapUrl: null, latitude: "13.81", longitude: "99.87" };
const upload = (n: number) => ({ key: `test/site-${n}-${Date.now()}.pdf`, fileName: `ทดสอบ-${n}.pdf`, mimeType: "application/pdf", sizeBytes: 100 });

describe.skipIf(!reachable)("sites save (DB)", () => {
  afterAll(() => db.$disconnect());

  it("สร้างสถานที่: หาเขตจากจังหวัด/อำเภอ บันทึก audit; ชื่อซ้ำ (ไม่สนช่องว่าง/ตัวพิมพ์) ไม่ได้", async () => {
    await rolledBack(async (tx) => {
      const r = await createSiteTx(tx, sample);
      if (!("ok" in r)) throw new Error("สร้างไม่สำเร็จ");
      const s = await tx.site.findUniqueOrThrow({ where: { id: r.id }, include: { region: true } });
      expect(s.region?.code).toBe("กฟก.3");
      expect(s.latitude?.toString()).toBe("13.81");
      expect(await tx.auditLog.count({ where: { actor: "test-tech", entity: "Site", entityId: r.id } })).toBe(1);
      expect(await createSiteTx(tx, { ...sample, name: `  ${sample.name.replace(" 1", "   1")} ` })).toMatchObject({ errors: { name: expect.any(String) } });
    });
  });

  it("รายการบริการ SITE ในสัญญา: ผูกตามชื่อ ไม่มีก็สร้าง; ชื่อในวงเล็บไม่ผูก; สร้างสถานที่เองแล้วผูกรายการที่ชื่อตรงกัน", async () => {
    const line = await db.serviceLineItem.findFirst({ where: { serviceType: "SITE", siteId: { not: null } }, select: { id: true, origin: true, siteId: true } });
    if (!line) return;
    await rolledBack(async (tx) => {
      expect(await siteForLineTx(tx, `  ${line.origin.toUpperCase()} `, null)).toBe(line.siteId);
      expect(await siteForLineTx(tx, "(ยังไม่ได้นำเข้า)", null)).toBeNull();
      const created = await siteForLineTx(tx, "สถานที่ทดสอบ (ตัวอย่าง) ใหม่", null);
      expect(created).toBeTruthy();
      expect(await tx.site.count({ where: { id: created! } })).toBe(1);

      // รายการที่ยังไม่ผูก: สร้างสถานที่เองด้วยชื่อที่ตรงกัน (ไม่สนเว้นวรรค) แล้วรายการถูกผูกให้
      const fresh = await siteForLineTx(tx, "สถานที่ทดสอบ (ตัวอย่าง) ผูกทีหลัง", null);
      await tx.serviceLineItem.update({ where: { id: line.id }, data: { siteId: null, origin: "สถานที่ทดสอบ (ตัวอย่าง) ผูกภายหลัง" } });
      const again = await createSiteTx(tx, { ...sample, name: "สถานที่ ทดสอบ (ตัวอย่าง) ผูกภายหลัง" });
      if (!("ok" in again)) throw new Error("สร้างไม่สำเร็จ");
      expect(again.id).not.toBe(fresh);
      expect((await tx.serviceLineItem.findUniqueOrThrow({ where: { id: line.id } })).siteId).toBe(again.id);
    });
  });

  it("ทรัพย์สิน: เจ้าของคู่สัญญาต้องใช้สถานที่นี้; แนบไฟล์ตอนเพิ่ม; แก้ไข; ลบพร้อมไฟล์คืน fileKey", async () => {
    const site = await db.site.findFirst({ where: { lineItems: { some: {} } }, select: { id: true } });
    if (!site) return;
    const owners = await siteCustomerIds(db, site.id);
    const outsider = await db.customer.findFirst({ where: { id: { notIn: owners } }, select: { id: true } });
    await rolledBack(async (tx) => {
      if (outsider) {
        expect(await addAssetTx(tx, site.id, { name: "อุปกรณ์ทดสอบ", detail: null, ownerType: "CUSTOMER", ownerCustomerId: outsider.id, ownerName: null, installedAt: "2026-11-01" }, [], "test-tech")).toMatchObject({
          errors: { ownerCustomerId: expect.any(String) },
        });
      }
      const r = await addAssetTx(tx, site.id, { name: "อุปกรณ์ทดสอบ", detail: "ตัวอย่าง", ownerType: owners.length ? "CUSTOMER" : "PEA", ownerCustomerId: owners[0] ?? null, ownerName: null, installedAt: "2026-11-01" }, [upload(1), upload(2)], "test-tech");
      if (!("ok" in r)) throw new Error("เพิ่มไม่สำเร็จ");
      const docs = await tx.document.findMany({ where: { siteAssetId: r.id } });
      expect(docs).toHaveLength(2);
      expect(docs.every((d) => d.siteId === site.id && d.uploadedBy === "test-tech")).toBe(true);
      expect(await tx.auditLog.count({ where: { actor: "test-tech", entity: "Document", entityId: { in: docs.map((d) => d.id) } } })).toBe(2);

      expect(await updateAssetTx(tx, site.id, r.id, { name: "อุปกรณ์ทดสอบ 2", detail: null, ownerType: "OTHER", ownerCustomerId: null, ownerName: "หจก. ตัวอย่าง", installedAt: "2026-11-01" })).toEqual({ ok: true });
      expect((await tx.siteAsset.findUniqueOrThrow({ where: { id: r.id } })).ownerName).toBe("หจก. ตัวอย่าง");

      const del = await deleteAssetTx(tx, site.id, r.id);
      expect(del).toMatchObject({ ok: true, fileKeys: expect.arrayContaining(docs.map((d) => d.fileKey)) });
      expect(await tx.document.count({ where: { siteAssetId: r.id } })).toBe(0);
      expect(await tx.siteAsset.count({ where: { id: r.id } })).toBe(0);
    });
  });

  it("เอกสารการบำรุงรักษา + รายละเอียด: ลบไฟล์ได้เฉพาะของสถานที่นี้", async () => {
    const sites = await db.site.findMany({ take: 2, select: { id: true } });
    if (sites.length < 2) return;
    const [a, b] = sites;
    await rolledBack(async (tx) => {
      expect(await updateMaintenanceTx(tx, a.id, "ตรวจทุก 3 เดือน (ตัวอย่าง)", "test-tech")).toEqual({ ok: true });
      const s = await tx.site.findUniqueOrThrow({ where: { id: a.id } });
      expect([s.maintenanceNote, s.maintenanceUpdatedBy]).toEqual(["ตรวจทุก 3 เดือน (ตัวอย่าง)", "test-tech"]);

      const f = await attachSiteFileTx(tx, a.id, null, upload(3), "รายงานตรวจ (ตัวอย่าง)", "test-tech");
      if (!("ok" in f)) throw new Error("แนบไม่สำเร็จ");
      expect(await deleteSiteFileTx(tx, b.id, f.id)).toMatchObject({ message: expect.any(String) });
      expect(await deleteSiteFileTx(tx, a.id, f.id)).toMatchObject({ ok: true });
    });
  });

  it("ชื่อต่างแค่เว้นวรรค/คำย่อ = สถานที่เดิม; เปลี่ยนชื่อแล้วชื่อเดิมยังผูกถูกที่", async () => {
    await rolledBack(async (tx) => {
      const r = await createSiteTx(tx, { ...sample, name: "สถานีไฟฟ้าทดสอบ (ตัวอย่าง) 9" });
      if (!("ok" in r)) throw new Error("สร้างไม่สำเร็จ");
      expect(await createSiteTx(tx, { ...sample, name: "สฟฟ. ทดสอบ (ตัวอย่าง) 9" })).toMatchObject({ errors: { name: expect.any(String) } });
      expect(await siteForLineTx(tx, "สฟฟ.ทดสอบ(ตัวอย่าง)9", null)).toBe(r.id);

      expect(await updateSiteTx(tx, r.id, { ...sample, name: "สถานีไฟฟ้าทดสอบชื่อใหม่ (ตัวอย่าง)" })).toEqual({ ok: true });
      expect(await siteForLineTx(tx, "สถานีไฟฟ้าทดสอบ (ตัวอย่าง) 9", null)).toBe(r.id);
      // เปลี่ยนกลับเป็นชื่อเดิม: ชื่อเดิมไม่ค้างเป็นชื่ออื่นซ้ำกับชื่อหลัก
      expect(await updateSiteTx(tx, r.id, { ...sample, name: "สถานีไฟฟ้าทดสอบ (ตัวอย่าง) 9" })).toEqual({ ok: true });
      expect((await tx.siteAlias.findMany({ where: { siteId: r.id } })).map((a) => a.name)).toEqual(["สถานีไฟฟ้าทดสอบชื่อใหม่ (ตัวอย่าง)"]);
    });
  });

  it("รวมสถานที่: ย้ายรายการบริการ/ทรัพย์สิน/ไฟล์ เติมช่องที่ว่าง ชื่อเดิมเป็นชื่ออื่น ลบที่ถูกรวม", async () => {
    await rolledBack(async (tx) => {
      const keep = await createSiteTx(tx, { ...sample, name: "สถานีไฟฟ้าทดสอบรวม (ตัวอย่าง)", province: null, district: null, latitude: null, longitude: null });
      const from = await createSiteTx(tx, { ...sample, name: "สถานีไฟฟ้าทดสอบรวม (ตัวอย่าง) 1" });
      if (!("ok" in keep) || !("ok" in from)) throw new Error("สร้างไม่สำเร็จ");
      const asset = await addAssetTx(tx, from.id, { name: "อุปกรณ์ทดสอบ", detail: null, ownerType: "PEA", ownerCustomerId: null, ownerName: null, installedAt: "2026-11-01" }, [upload(9)], "test-tech");
      if (!("ok" in asset)) throw new Error("เพิ่มไม่สำเร็จ");
      await updateMaintenanceTx(tx, from.id, "บันทึกตัวอย่าง", "test-tech");
      expect(await markDistinctTx(tx, keep.id, from.id, "test-tech")).toEqual({ ok: true });

      expect(await mergeSitesTx(tx, keep.id, from.id)).toEqual({ ok: true });
      expect(await tx.site.count({ where: { id: from.id } })).toBe(0);
      expect((await tx.siteAsset.findUniqueOrThrow({ where: { id: asset.id } })).siteId).toBe(keep.id);
      expect(await tx.document.count({ where: { siteAssetId: asset.id, siteId: keep.id } })).toBe(1);
      const k = await tx.site.findUniqueOrThrow({ where: { id: keep.id }, include: { aliases: true } });
      expect([k.province, k.latitude?.toString(), k.maintenanceNote]).toEqual(["ราชบุรี", "13.81", "บันทึกตัวอย่าง"]);
      expect(k.aliases.map((a) => a.name)).toEqual(["สถานีไฟฟ้าทดสอบรวม (ตัวอย่าง) 1"]);
      expect(await tx.siteDistinctPair.count({ where: { OR: [{ siteAId: from.id }, { siteBId: from.id }] } })).toBe(0);
      expect(await siteForLineTx(tx, "สฟฟ.ทดสอบรวม (ตัวอย่าง) 1", null)).toBe(keep.id);
      expect(await tx.auditLog.count({ where: { actor: "test-tech", entity: "Site", entityId: from.id, field: null, newValue: { equals: Prisma.DbNull } } })).toBeGreaterThan(0);
    });
  });

  it("จัดระเบียบชื่อ: รวมสถานที่ที่คีย์ใหม่ตรงกัน รันซ้ำแล้วไม่เปลี่ยนอะไร", async () => {
    await rolledBack(async (tx) => {
      // จำลองข้อมูลเดิมที่คีย์แบบเก่า (ไม่ตัดเว้นวรรค) ทำให้ชื่อเว้นวรรคต่างกันกลายเป็น 2 สถานที่
      const a = await tx.site.create({ data: { name: "สถานีไฟฟ้าทดสอบ (ตัวอย่าง) 7", nameKey: "สถานีไฟฟ้าทดสอบ (ตัวอย่าง) 7" } });
      const b = await tx.site.create({ data: { name: "สถานีไฟฟ้า ทดสอบ (ตัวอย่าง) 7", nameKey: "สถานีไฟฟ้า ทดสอบ (ตัวอย่าง) 7" } });
      const r = await dedupeSitesTx(tx);
      expect(r.merged).toContainEqual({ keep: a.name, from: b.name });
      expect(await tx.site.count({ where: { id: { in: [a.id, b.id] } } })).toBe(1);
      expect((await dedupeSitesTx(tx)).merged).toEqual([]);
    });
  });
});
