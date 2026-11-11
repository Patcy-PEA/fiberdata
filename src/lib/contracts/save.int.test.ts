/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db } from "@/lib/db";
import { getStorage, newFileKey } from "@/lib/files/storage";
import { createContractTx, reviseContractTx } from "./save";
import { emptyLine, parseHeader, parseRevision, type LineDraft, type RevisionDraft } from "./validate";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const TODAY = "2026-11-10";

const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

const line = (o: Partial<LineDraft>): LineDraft => ({ ...emptyLine(o.serviceType ?? ""), ...o });

describe.skipIf(!reachable)("สร้าง/แก้ไขสัญญา (DB)", () => {
  afterAll(() => db.$disconnect());

  it("สร้างสัญญาต้นฉบับ → แก้ไขครั้งที่ 1 เป็น revision ใหม่ ไม่เขียนทับ, core ย้ายตาม, audit ครบ แล้ว rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    // ช่วงสายที่ยังมี core ว่างพอ
    const seg = await db.fiberSegment.findFirstOrThrow({
      where: { coreAssignments: { some: { status: "FREE", coreNumber: { in: [1, 2, 3] } } } },
      select: { id: true, nodeA: true, nodeB: true, distanceKm: true, coreAssignments: { where: { status: "FREE" }, select: { coreNumber: true }, orderBy: { coreNumber: "asc" }, take: 1 } },
    });
    const freeNo = seg.coreAssignments[0].coreNumber!;
    const before = { contracts: await db.contract.count(), audit: await db.auditLog.count(), cores: await db.coreAssignment.count() };

    const df = (cores: string, coreNumbers: string) =>
      line({ serviceType: "DARK_FIBER", origin: seg.nodeA, destination: seg.nodeB, distanceKm: seg.distanceKm.toString(), quantity: cores, coreNumbers, fiberSegmentId: seg.id });
    const rev0: RevisionDraft = {
      revisionType: "ORIGINAL",
      signedDate: "01/10/2569",
      documentRefs: "",
      note: "",
      guaranteeAmount: "",
      sharedWith: [],
      phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines: [df("2", String(freeNo)), line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1" })] }],
    };
    const h = parseHeader({ contractNo: "บ.9999/2569", customerId: customer.id, guaranteeType: "E_LG", regionId: "", autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
    const r0 = parseRevision(rev0);
    const r1 = parseRevision({ ...rev0, revisionType: "AMENDMENT", note: "เพิ่ม core", phases: [{ ...rev0.phases[0], effectiveStart: "01/01/2570", lines: [df("3", String(freeNo))] }] });
    if (!h.ok || !r0.ok || !r1.ok) throw new Error("parse failed");

    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const created = await createContractTx(tx, h.data, r0.data, TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        const dup = await createContractTx(tx, h.data, r0.data, TODAY);
        const revised = await reviseContractTx(tx, created.id, r1.data, TODAY);
        const k = await tx.contract.findUniqueOrThrow({
          where: { id: created.id },
          include: { revisions: { orderBy: { revisionNo: "asc" }, include: { phases: { include: { lineItems: { include: { coreAssignments: true } } } } } } },
        });
        seen = {
          dup,
          revised,
          revisions: k.revisions.map((r) => [r.revisionNo, r.revisionType, r.totalContractValue?.toString(), r.guaranteeAmount?.toString()]),
          monthly: k.revisions.map((r) => r.phases[0].monthlyTotal.toString()),
          rev0Cores: k.revisions[0].phases[0].lineItems[0].coreAssignments.length,
          rev1Cores: k.revisions[1].phases[0].lineItems[0].coreAssignments.map((c) => [c.coreNumber, c.status]),
          header: [k.startDate?.toISOString().slice(0, 10), k.endDate?.toISOString().slice(0, 10), k.guaranteeAmount?.toString()],
          audit: (await tx.auditLog.count()) - before.audit,
          notified: await tx.notification.count({ where: { type: "CONTRACT_AMENDED", payload: { path: ["contractId"], equals: created.id } } }),
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    const df2 = (2 * Number(seg.distanceKm) * 1100).toFixed(2);
    expect(seen.dup).toEqual({ errors: { contractNo: "เลขที่สัญญานี้มีในระบบแล้ว" } });
    expect(seen.revised).toHaveProperty("id");
    expect(seen.revised).toHaveProperty("revisionNo", 1);
    // ครั้งที่ 0 ยังอยู่ (ไม่เขียนทับ) + ครั้งที่ 1 ใหม่
    expect((seen.revisions as unknown[][]).map((r) => r.slice(0, 2))).toEqual([
      [0, "ORIGINAL"],
      [1, "AMENDMENT"],
    ]);
    expect((seen.monthly as string[])[0]).not.toBe("0");
    expect(Number(df2)).toBeGreaterThan(0);
    // core: ครั้งแรก 2 (เลขที่ระบุ + รอระบุ 1) → ครั้งใหม่ย้ายมาทั้ง 2 + รอระบุเพิ่ม 1, ครั้งเดิมไม่เหลือ core ผูก
    expect(seen.rev0Cores).toBe(0);
    expect((seen.rev1Cores as [number | null, string][]).sort()).toEqual([[freeNo, "IN_USE"], [null, "PENDING"], [null, "PENDING"]].sort());
    expect(seen.header).toEqual(["2026-10-01", "2029-09-30", (seen.revisions as string[][])[1][3]]);
    expect(seen.audit as number).toBeGreaterThan(8);
    expect(seen.notified).toBe(1);

    // rollback ครบ
    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.auditLog.count()).toBe(before.audit);
    expect(await db.coreAssignment.count()).toBe(before.cores);
  });

  it("แนบไฟล์ที่อัปโหลดไว้ → สร้าง Document ผูกกับฉบับต้นฉบับใน transaction เดียวกัน; key ไม่มีไฟล์ → error แล้ว rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const before = { contracts: await db.contract.count(), audit: await db.auditLog.count(), docs: await db.document.count() };
    const rev0: RevisionDraft = {
      revisionType: "ORIGINAL",
      signedDate: "01/10/2569",
      documentRefs: "",
      note: "",
      guaranteeAmount: "",
      sharedWith: [],
      phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines: [line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1" })] }],
    };
    const h = parseHeader({ contractNo: "บ.9998/2569", customerId: customer.id, guaranteeType: "E_LG", regionId: "", autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
    const r0 = parseRevision(rev0);
    const r1 = parseRevision({ ...rev0, revisionType: "AMENDMENT", phases: [{ ...rev0.phases[0], effectiveStart: "01/01/2570" }] });
    if (!h.ok || !r0.ok || !r1.ok) throw new Error("parse failed");

    const bytes = new TextEncoder().encode("%PDF-1.4\n% ตัวอย่างสำหรับทดสอบ\n");
    const key = newFileKey("pdf");
    const key2 = newFileKey("pdf");
    await getStorage().put(key, bytes, "application/pdf");
    await getStorage().put(key2, bytes, "application/pdf");
    const att = { key, fileName: "สัญญาตัวอย่าง.pdf", mimeType: "application/pdf", sizeBytes: bytes.byteLength, kind: "CONTRACT" as const, annexNo: null, title: null };
    const att2 = { ...att, key: key2, fileName: "ผนวก 1 ตัวอย่าง.pdf", kind: "ANNEX" as const, annexNo: 1 };
    const MISSING = "ไม่พบไฟล์ที่อัปโหลด กรุณาอัปโหลดใหม่";

    let seen: Record<string, unknown> = {};
    try {
      await expect(
        auditedTransaction(kbt, async (tx) => {
          // แนบหลายไฟล์พร้อมกัน → ทุกไฟล์ผูกกับฉบับต้นฉบับ
          const created = await createContractTx(tx, h.data, r0.data, TODAY, [att, att2]);
          if (!("id" in created)) throw new Error(JSON.stringify(created));
          const rev = await tx.contractRevision.findFirstOrThrow({ where: { contractId: created.id, revisionNo: 0 }, select: { id: true } });
          seen = {
            docs: await tx.document.findMany({
              where: { contractId: created.id },
              orderBy: { fileName: "asc" },
              select: { kind: true, annexNo: true, revisionId: true, fileKey: true, fileName: true, sizeBytes: true, uploadedBy: true },
            }),
            rev0Id: rev.id,
            // ไฟล์ที่ 2 หายจาก storage → error ที่ไฟล์นั้น
            missing: await reviseContractTx(tx, created.id, r1.data, TODAY, [att, { ...att, key: newFileKey("pdf") }]),
            unsafe: await reviseContractTx(tx, created.id, r1.data, TODAY, [{ ...att, key: "../../etc/passwd" }]),
            // แนบไฟล์เดียวกันซ้ำ
            duplicate: await reviseContractTx(tx, created.id, r1.data, TODAY, [att, att]),
            revisions: await tx.contractRevision.count({ where: { contractId: created.id } }),
          };
          throw new Rollback();
        }),
      ).rejects.toBeInstanceOf(Rollback);
    } finally {
      await getStorage().delete(key);
      await getStorage().delete(key2);
    }

    const doc = { revisionId: seen.rev0Id, sizeBytes: bytes.byteLength, uploadedBy: kbt.actor };
    expect(seen.docs).toEqual([
      { ...doc, kind: "ANNEX", annexNo: 1, fileKey: key2, fileName: "ผนวก 1 ตัวอย่าง.pdf" },
      { ...doc, kind: "CONTRACT", annexNo: null, fileKey: key, fileName: "สัญญาตัวอย่าง.pdf" },
    ]);
    expect(seen.missing).toEqual({ errors: { "attachments.1": MISSING } });
    expect(seen.unsafe).toEqual({ errors: { "attachments.0": MISSING } });
    expect(seen.duplicate).toEqual({ errors: { "attachments.1": "ไฟล์นี้แนบซ้ำแล้ว" } });
    // revise ที่ error ไม่เขียน revision ใหม่
    expect(seen.revisions).toBe(1);

    // rollback ครบ + ไฟล์ทดสอบถูกลบ
    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.auditLog.count()).toBe(before.audit);
    expect(await db.document.count()).toBe(before.docs);
    expect(await getStorage().get(key)).toBeNull();
    expect(await getStorage().get(key2)).toBeNull();
  });
});
