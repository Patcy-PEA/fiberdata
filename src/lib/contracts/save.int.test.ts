/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db } from "@/lib/db";
import { getStorage, newFileKey } from "@/lib/files/storage";
import { createContractTx, CUSTOMER_IS_PARTNER, deleteRevisionTx, editRevisionTx, ONLY_LATEST, reviseContractTx, updateContractHeaderTx } from "./save";
import { deleteContractsTx } from "./delete";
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
      phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines: [df("2", String(freeNo)), line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1" })] }],
    };
    const h = parseHeader({ contractNo: "บ.9999/2569", customerId: customer.id, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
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
    expect((seen.rev1Cores as [number | null, string][]).sort()).toEqual(
      [
        [freeNo, "IN_USE"],
        [null, "PENDING"],
        [null, "PENDING"],
      ].sort(),
    );
    expect(seen.header).toEqual(["2026-10-01", "2029-09-30", (seen.revisions as string[][])[1][3]]);
    expect(seen.audit as number).toBeGreaterThan(8);
    expect(seen.notified).toBe(1);

    // rollback ครบ
    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.auditLog.count()).toBe(before.audit);
    expect(await db.coreAssignment.count()).toBe(before.cores);
  });

  it("หลักประกันหลายรายการ: บันทึกกับฉบับ ยอดรวมเข้า guaranteeAmount, แก้ไขฉบับเดิมแทนที่รายการ, rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const before = await db.contractGuarantee.count();
    const g = (type: "CASH" | "E_LG", amount: string, validTo: string) => ({ type, amount, validFrom: "01/10/2569", validTo, note: "" });
    const base = draftOf([line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1" })]);
    const h = hdr("บ.9998/2569", customer.id);
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const created = await createContractTx(tx, h, rev({ ...base, guarantees: [g("CASH", "100000", "30/09/2570"), g("E_LG", "250000", "30/09/2572")] }), TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        const read = () => tx.contractRevision.findFirstOrThrow({ where: { contractId: created.id, revisionNo: 0 }, include: { guarantees: { orderBy: { amount: "asc" } } } });
        const first = await read();
        expect(first.guaranteeAmount?.toString()).toBe("350000");
        expect(first.guarantees.map((x) => [x.type, x.amount.toString()])).toEqual([
          ["CASH", "100000"],
          ["E_LG", "250000"],
        ]);
        const edited = await editRevisionTx(tx, created.id, 0, null, rev({ ...base, guarantees: [g("E_LG", "400000", "30/09/2573")] }), TODAY);
        expect("id" in edited).toBe(true);
        const second = await read();
        expect(second.guaranteeAmount?.toString()).toBe("400000");
        expect(second.guarantees.map((x) => x.amount.toString())).toEqual(["400000"]);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(await db.contractGuarantee.count()).toBe(before);
  });

  it("แก้ไขฉบับ: ไฟล์ของหลักประกันผูกกับแถวใหม่ตามรหัสเดิมของแถว (ไม่ตามลำดับ), rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const base = draftOf([line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1" })]);
    const h = hdr("บ.9992/2569", customer.id);
    const g = (type: "CASH" | "E_LG", amount: string, validTo: string) => ({ type, amount, validFrom: "01/10/2569", validTo, note: "" });
    const bytes = new TextEncoder().encode("%PDF-1.4\n% ตัวอย่างสำหรับทดสอบ\n");
    const key = newFileKey("pdf");
    await getStorage().put(key, bytes, "application/pdf");
    const att = { key, fileName: "หลักประกันตัวอย่าง.pdf", mimeType: "application/pdf", sizeBytes: bytes.byteLength, kind: "GUARANTEE" as const, annexNo: null, title: null, guaranteeIndex: 0 };

    let seen: Record<string, unknown> = {};
    try {
      await expect(
        auditedTransaction(kbt, async (tx) => {
          const created = await createContractTx(tx, h, rev({ ...base, guarantees: [g("CASH", "100000", "30/09/2570"), g("E_LG", "250000", "30/09/2572")] }), TODAY, [att]);
          if (!("id" in created)) throw new Error(JSON.stringify(created));
          const revId = (await tx.contractRevision.findFirstOrThrow({ where: { contractId: created.id, revisionNo: 0 }, select: { id: true } })).id;
          const before = await tx.contractGuarantee.findMany({ where: { revisionId: revId }, orderBy: { amount: "asc" }, select: { id: true, type: true } });
          const oldCashId = before.find((x) => x.type === "CASH")!.id;
          const doc0 = await tx.document.findFirstOrThrow({ where: { revisionId: revId, kind: "GUARANTEE" }, select: { guaranteeId: true } });
          // แก้ไข: สลับลำดับแถว (E_LG ขึ้นก่อน) แต่ส่งรหัสเดิมของแต่ละแถว
          const edited = await editRevisionTx(
            tx,
            created.id,
            0,
            null,
            rev({
              ...base,
              guarantees: [
                { id: before.find((x) => x.type === "E_LG")!.id, ...g("E_LG", "250000", "30/09/2572") },
                { id: oldCashId, ...g("CASH", "100000", "30/09/2570") },
              ],
            }),
            TODAY,
          );
          const cash = await tx.contractGuarantee.findFirstOrThrow({ where: { revisionId: revId, type: "CASH" }, select: { id: true } });
          const doc1 = await tx.document.findFirstOrThrow({ where: { revisionId: revId, kind: "GUARANTEE" }, select: { guaranteeId: true } });
          seen = {
            before: doc0.guaranteeId === oldCashId,
            edited: "id" in edited,
            newRowCreated: cash.id !== oldCashId,
            linkedToNewCash: doc1.guaranteeId === cash.id,
          };
          throw new Rollback();
        }),
      ).rejects.toBeInstanceOf(Rollback);
    } finally {
      await getStorage().delete(key);
    }

    expect(seen).toEqual({ before: true, edited: true, newRowCreated: true, linkedToNewCash: true });
  });

  const draftOf = (lines: LineDraft[]): RevisionDraft => ({
    revisionType: "ORIGINAL",
    signedDate: "01/10/2569",
    documentRefs: "",
    note: "",
    guaranteeAmount: "",
    phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines }],
  });
  const hdr = (no: string, customerId: string) => {
    const h = parseHeader({ contractNo: no, customerId, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
    if (!h.ok) throw new Error("parse header failed");
    return h.data;
  };
  const rev = (d: RevisionDraft) => {
    const r = parseRevision(d);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));
    return r.data;
  };
  const dfRow = (origin: string, destination: string, o: Partial<LineDraft> = {}) => line({ serviceType: "DARK_FIBER", origin, destination, distanceKm: "10", quantity: "2", ...o });

  it("one segment for repeated new route: เส้นทางใหม่ที่พิมพ์ซ้ำ (A→B และ B→A) สร้างช่วงสายเดียว 24 core", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const before = { segs: await db.fiberSegment.count(), cores: await db.coreAssignment.count(), audit: await db.auditLog.count() };
    const no = "บ.9997/2569";
    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const segsBefore = await tx.fiberSegment.count();
        const created = await createContractTx(tx, hdr(no, customer.id), rev(draftOf([dfRow("จุดทดสอบ ก", "จุดทดสอบ ข"), dfRow("จุดทดสอบ ข", "จุดทดสอบ ก")])), TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        const lines = await tx.serviceLineItem.findMany({ where: { phase: { revision: { contractId: created.id } } }, select: { fiberSegmentId: true } });
        const segId = lines[0].fiberSegmentId;
        const seg = segId
          ? await tx.fiberSegment.findUnique({ where: { id: segId }, select: { totalCores: true, note: true, cableType: true, coreAssignments: { select: { coreNumber: true } } } })
          : null;
        seen = {
          newSegs: (await tx.fiberSegment.count()) - segsBefore,
          ids: lines.map((l) => l.fiberSegmentId),
          totalCores: seg?.totalCores,
          note: seg?.note,
          cable: seg?.cableType,
          coreNos: seg?.coreAssignments.flatMap((c) => (c.coreNumber == null ? [] : [c.coreNumber])).sort((a, b) => a - b),
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(seen.newSegs).toBe(1);
    const ids = seen.ids as (string | null)[];
    expect(ids[0]).toBeTruthy();
    expect(ids[1]).toBe(ids[0]);
    expect(seen.totalCores).toBe(24);
    expect(seen.note).toContain(no);
    expect(seen.cable).toBe("ADSS");
    expect(seen.coreNos).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    expect(await db.fiberSegment.count()).toBe(before.segs);
    expect(await db.coreAssignment.count()).toBe(before.cores);
    expect(await db.auditLog.count()).toBe(before.audit);
  });

  it("Wavelength อยู่แถวแรกบนเส้นทางใหม่ → DF กับ OPGW ยังได้เส้นทางของตัวเอง ไม่รวมกันบน 24 core เส้นเดียว", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const before = { segs: await db.fiberSegment.count(), audit: await db.auditLog.count() };
    const [a, b] = ["จุดทดสอบ ค", "จุดทดสอบ ง"];
    let seen: { type: string; seg: string | null }[] = [];
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const lines = [
          line({ serviceType: "WAVELENGTH", origin: a, destination: b, distanceKm: "10", quantity: "1" }),
          dfRow(a, b, { quantity: "20" }),
          line({ serviceType: "OPGW", origin: b, destination: a, distanceKm: "10", quantity: "20" }),
        ];
        const created = await createContractTx(tx, hdr("บ.9990/2569", customer.id), rev(draftOf(lines)), TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        const rows = await tx.serviceLineItem.findMany({ where: { phase: { revision: { contractId: created.id } } }, select: { serviceType: true, fiberSegmentId: true } });
        seen = rows.map((r) => ({ type: r.serviceType, seg: r.fiberSegmentId }));
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    const segOf = (t: string) => seen.find((r) => r.type === t)?.seg;
    expect(segOf("DARK_FIBER")).toBeTruthy();
    expect(segOf("OPGW")).toBeTruthy();
    expect(segOf("OPGW")).not.toBe(segOf("DARK_FIBER"));
    expect(await db.fiberSegment.count()).toBe(before.segs);
    expect(await db.auditLog.count()).toBe(before.audit);
  });

  it("เส้นทางที่ตรงกับของเดิม (ต่างช่องว่าง/ตัวพิมพ์) → ใช้ช่วงสายเดิม ไม่สร้างใหม่", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const seg = await db.fiberSegment.findFirstOrThrow({ where: { OR: [{ cableType: "ADSS" }, { cableType: null }] }, select: { id: true, nodeA: true, nodeB: true } });
    // กลับทิศ + ช่องว่างซ้อน + ตัวพิมพ์ใหญ่
    const messy = (s: string) => `  ${s.replace(/ /g, "  ").toUpperCase()} `;
    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const segsBefore = await tx.fiberSegment.count();
        const created = await createContractTx(tx, hdr("บ.9996/2569", customer.id), rev(draftOf([dfRow(messy(seg.nodeB), messy(seg.nodeA))])), TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        const l = await tx.serviceLineItem.findFirstOrThrow({ where: { phase: { revision: { contractId: created.id } } }, select: { fiberSegmentId: true } });
        seen = { newSegs: (await tx.fiberSegment.count()) - segsBefore, id: l.fiberSegmentId };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(seen.newSegs).toBe(0);
    // อาจมีเส้นทางเดียวกันหลายแถว — ต้องเป็นช่วงสายที่ nodes ตรงกัน
    const hit = await db.fiberSegment.findUniqueOrThrow({ where: { id: seen.id as string }, select: { nodeA: true, nodeB: true } });
    expect([hit.nodeA, hit.nodeB].sort()).toEqual([seg.nodeA, seg.nodeB].sort());
  });

  it("เส้นทางใหม่ที่ขอ core เกิน 24 → error ที่จำนวน ไม่สร้างช่วงสาย/สัญญา", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const before = { segs: await db.fiberSegment.count(), contracts: await db.contract.count(), cores: await db.coreAssignment.count(), audit: await db.auditLog.count() };
    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        seen = {
          out: await createContractTx(tx, hdr("บ.9992/2569", customer.id), rev(draftOf([dfRow("จุดทดสอบ จ", "จุดทดสอบ ฉ", { quantity: "30" })])), TODAY),
          segs: (await tx.fiberSegment.count()) - before.segs,
          contracts: (await tx.contract.count()) - before.contracts,
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(seen.out).toEqual({ errors: { "phases.0.lines.0.quantity": "ช่วงสายนี้มี 24 core" } });
    expect(seen.segs).toBe(0);
    expect(seen.contracts).toBe(0);
    expect(await db.fiberSegment.count()).toBe(before.segs);
    expect(await db.coreAssignment.count()).toBe(before.cores);
    expect(await db.auditLog.count()).toBe(before.audit);
  });

  it("เส้นทางใหม่เดียวกัน 20 + 10 core ในสัญญาเดียว → error ที่จำนวนทั้งสองแถว ไม่สร้างช่วงสาย", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const before = { segs: await db.fiberSegment.count(), contracts: await db.contract.count() };
    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        seen = {
          out: await createContractTx(
            tx,
            hdr("บ.9990/2569", customer.id),
            rev(draftOf([dfRow("จุดทดสอบ ช", "จุดทดสอบ ซ", { quantity: "20" }), dfRow("จุดทดสอบ ซ", "จุดทดสอบ ช", { quantity: "10" })])),
            TODAY,
          ),
          segs: (await tx.fiberSegment.count()) - before.segs,
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    const msg = "เส้นทาง จุดทดสอบ ช – จุดทดสอบ ซ ใช้รวม 30 core เกินจำนวน core ของเส้นทาง (24 core) อยู่ 6 core";
    expect(seen.out).toEqual({ errors: { "phases.0.lines.0.quantity": msg, "phases.0.lines.1.quantity": msg } });
    expect(seen.segs).toBe(0);
    expect(await db.fiberSegment.count()).toBe(before.segs);
    expect(await db.contract.count()).toBe(before.contracts);
  });

  it("แถวที่จับคู่กับช่วงสายเดิมแต่เลข core เกินจำนวน core ของช่วงสาย → error ที่เลข core", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const seg = await db.fiberSegment.findFirstOrThrow({ where: { OR: [{ cableType: "ADSS" }, { cableType: null }] }, select: { nodeA: true, nodeB: true, totalCores: true } });
    // เลือกเส้นทางที่ไม่ซ้ำกับช่วงสายอื่น เพื่อให้จับคู่ได้ช่วงสายนี้แน่นอน
    const bad = String(seg.totalCores + 1);
    const before = { segs: await db.fiberSegment.count(), contracts: await db.contract.count() };
    let seen: unknown;
    await expect(
      auditedTransaction(kbt, async (tx) => {
        seen = await createContractTx(tx, hdr("บ.9991/2569", customer.id), rev(draftOf([dfRow(seg.nodeA, seg.nodeB, { quantity: "1", coreNumbers: bad })])), TODAY);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(seen).toEqual({ errors: { "phases.0.lines.0.coreNumbers": `ช่วงสายนี้มี ${seg.totalCores} core` } });
    expect(await db.fiberSegment.count()).toBe(before.segs);
    expect(await db.contract.count()).toBe(before.contracts);
  });

  it("ใช้ร่วมรายแถว: บันทึกคู่ร่วมต่อแถว + รวมที่ฉบับ; ใส่บริษัทของตัวเอง/ไม่รู้จัก → error ราย path ไม่เขียนอะไร", async () => {
    const [own, other, third] = await db.customer.findMany({ take: 3, orderBy: { id: "asc" }, select: { id: true } });
    const before = { contracts: await db.contract.count(), partners: await db.revisionSharePartner.count(), lineShares: await db.lineSharePartner.count(), audit: await db.auditLog.count() };
    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const row = (sharedWith: string[]) => dfRow("จุดทดสอบ ค", "จุดทดสอบ ง", { sharedWith });
        const ok = await createContractTx(tx, hdr("บ.9995/2569", own.id), rev(draftOf([row([other.id]), row([other.id, third.id]), row([])])), TODAY);
        if (!("id" in ok)) throw new Error(JSON.stringify(ok));
        const partners = await tx.revisionSharePartner.findMany({ where: { revision: { contractId: ok.id } }, select: { customerId: true }, orderBy: { customerId: "asc" } });
        const items = await tx.serviceLineItem.findMany({
          where: { phase: { revision: { contractId: ok.id } } },
          orderBy: { lineNo: "asc" },
          select: { shareRatio: true, sharePartners: { select: { customerId: true }, orderBy: { customerId: "asc" } } },
        });
        const contractsAfterOk = await tx.contract.count();
        seen = {
          partners,
          items,
          own: await createContractTx(tx, hdr("บ.9994/2569", own.id), rev(draftOf([row([own.id])])), TODAY),
          unknown: await createContractTx(tx, hdr("บ.9993/2569", own.id), rev(draftOf([row([]), row(["ไม่มีจริง"])])), TODAY),
          reviseOwn: await reviseContractTx(tx, ok.id, rev({ ...draftOf([row([own.id])]), revisionType: "AMENDMENT" }), TODAY),
          written: (await tx.contract.count()) - contractsAfterOk,
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(seen.partners).toEqual([other.id, third.id].sort().map((customerId) => ({ customerId })));
    const items = seen.items as { shareRatio: unknown; sharePartners: { customerId: string }[] }[];
    expect(items.map((i) => i.sharePartners.map((p) => p.customerId))).toEqual([[other.id], [other.id, third.id].sort(), []]);
    expect(items.map((i) => (i.shareRatio == null ? null : Number(i.shareRatio)))).toEqual([0.5, 0.333333, null]);
    expect(seen.own).toEqual({ errors: { "phases.0.lines.0.sharedWith": "บริษัทของฉบับนี้ไม่ต้องเลือกในกลุ่มใช้ร่วม" } });
    expect(seen.unknown).toEqual({ errors: { "phases.0.lines.1.sharedWith": "ไม่พบบริษัทที่ใช้ร่วม" } });
    expect(seen.reviseOwn).toEqual({ errors: { "phases.0.lines.0.sharedWith": "บริษัทของฉบับนี้ไม่ต้องเลือกในกลุ่มใช้ร่วม" } });
    expect(seen.written).toBe(0);
    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.revisionSharePartner.count()).toBe(before.partners);
    expect(await db.lineSharePartner.count()).toBe(before.lineShares);
    expect(await db.auditLog.count()).toBe(before.audit);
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
      phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines: [line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1" })] }],
    };
    const h = parseHeader({ contractNo: "บ.9998/2569", customerId: customer.id, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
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
  it("แก้ไขข้อมูลที่กรอกผิดของฉบับล่าสุด: แก้ในฉบับเดิม (ไม่เพิ่มฉบับ), core เลขเดิมคงไว้, ฉบับก่อนหน้าแก้ไม่ได้ แล้ว rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const seg = await db.fiberSegment.findFirstOrThrow({
      where: { coreAssignments: { some: { status: "FREE", coreNumber: { in: [1, 2, 3] } } } },
      select: { id: true, nodeA: true, nodeB: true, distanceKm: true, coreAssignments: { where: { status: "FREE" }, select: { coreNumber: true }, orderBy: { coreNumber: "asc" }, take: 1 } },
    });
    const freeNo = seg.coreAssignments[0].coreNumber!;
    const before = { contracts: await db.contract.count(), audit: await db.auditLog.count(), cores: await db.coreAssignment.count() };
    const df = (cores: string, rate = "") =>
      line({ serviceType: "DARK_FIBER", origin: seg.nodeA, destination: seg.nodeB, distanceKm: seg.distanceKm.toString(), quantity: cores, coreNumbers: String(freeNo), fiberSegmentId: seg.id, rate });
    const rev0: RevisionDraft = {
      revisionType: "ORIGINAL",
      signedDate: "01/10/2569",
      documentRefs: "",
      note: "",
      guaranteeAmount: "",
      phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines: [df("2")] }],
    };
    const h = parseHeader({ contractNo: "บ.9997/2569", customerId: customer.id, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
    const r0 = parseRevision(rev0);
    const r1 = parseRevision({ ...rev0, revisionType: "AMENDMENT", phases: [{ ...rev0.phases[0], effectiveStart: "01/01/2570", lines: [df("3")] }] });
    // แก้ครั้งที่ 1: กรอกจำนวน core ผิด 3 → 2 และอัตราผิด
    const fixed = parseRevision({ ...rev0, revisionType: "AMENDMENT", phases: [{ ...rev0.phases[0], effectiveStart: "01/01/2570", lines: [df("2", "1000")] }] });
    if (!h.ok || !r0.ok || !r1.ok || !fixed.ok) throw new Error("parse failed");

    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction({ ...kbt, reason: "แก้ไขข้อมูลที่กรอกผิด: ทดสอบ" }, async (tx) => {
        const created = await createContractTx(tx, h.data, r0.data, TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        await reviseContractTx(tx, created.id, r1.data, TODAY);
        const revBefore = await tx.contractRevision.findFirstOrThrow({ where: { contractId: created.id, revisionNo: 1 }, select: { id: true } });
        const oldOnly = await editRevisionTx(tx, created.id, 0, h.data, r0.data, TODAY);
        const edited = await editRevisionTx(tx, created.id, 1, null, fixed.data, TODAY);
        const k = await tx.contract.findUniqueOrThrow({
          where: { id: created.id },
          include: { revisions: { orderBy: { revisionNo: "asc" }, include: { phases: { include: { lineItems: { include: { coreAssignments: true } } } } } } },
        });
        seen = {
          oldOnly,
          edited,
          sameRow: k.revisions[1].id === revBefore.id,
          revisions: k.revisions.map((r) => [r.revisionNo, r.revisionType]),
          line: [k.revisions[1].phases[0].lineItems[0].quantity?.toString(), k.revisions[1].phases[0].lineItems[0].rate?.toString()],
          cores: k.revisions[1].phases[0].lineItems[0].coreAssignments.map((c) => [c.coreNumber, c.status]),
          contractCores: await tx.coreAssignment.count({ where: { serviceLineItem: { phase: { revision: { contractId: created.id } } } } }),
          reasoned: await tx.auditLog.count({ where: { entity: "ServiceLineItem", reason: { contains: "แก้ไขข้อมูลที่กรอกผิด" } } }),
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    expect(seen.oldOnly).toEqual({ message: ONLY_LATEST });
    expect(seen.edited).toEqual(expect.objectContaining({ revisionNo: 1 }));
    // ยังเป็น 2 ฉบับ และครั้งที่ 1 เป็นแถวเดิม (แก้ในฉบับเดิม)
    expect(seen.sameRow).toBe(true);
    expect(seen.revisions).toEqual([
      [0, "ORIGINAL"],
      [1, "AMENDMENT"],
    ]);
    expect(seen.line).toEqual(["2", "1000"]);
    // core: เลขเดิมยังผูกอยู่ + รอระบุ 1 (จาก 3 เหลือ 2 → รอระบุส่วนเกินถูกลบ)
    expect((seen.cores as [number | null, string][]).sort()).toEqual(
      [
        [freeNo, "IN_USE"],
        [null, "PENDING"],
      ].sort(),
    );
    expect(seen.contractCores).toBe(2);
    expect(seen.reasoned as number).toBeGreaterThan(0);

    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.auditLog.count()).toBe(before.audit);
    expect(await db.coreAssignment.count()).toBe(before.cores);
  });
  it("แก้ไขต้นฉบับโดยไม่ส่งหัวสัญญา: แก้เฉพาะฉบับ หัวสัญญาคงเดิม แล้ว rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const rev0: RevisionDraft = {
      revisionType: "ORIGINAL",
      signedDate: "01/10/2569",
      documentRefs: "",
      note: "",
      guaranteeAmount: "",
      phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines: [line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1" })] }],
    };
    const h = parseHeader({ contractNo: "บ.9996/2569", customerId: customer.id, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
    const r0 = parseRevision(rev0);
    const fixed = parseRevision({ ...rev0, note: "แก้ไขหมายเหตุ", documentRefs: "อ้างอิงใหม่" });
    if (!h.ok || !r0.ok || !fixed.ok) throw new Error("parse failed");

    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction({ ...kbt, reason: "แก้ไขข้อมูลที่กรอกผิด: ทดสอบ" }, async (tx) => {
        const created = await createContractTx(tx, h.data, r0.data, TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        const edited = await editRevisionTx(tx, created.id, 0, null, fixed.data, TODAY);
        const k = await tx.contract.findUniqueOrThrow({ where: { id: created.id }, include: { revisions: true } });
        seen = { edited, contractNo: k.contractNo, customerId: k.customerId, revisions: k.revisions.length, note: k.revisions[0].note, refs: k.revisions[0].documentRefs };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    expect(seen.edited).toEqual(expect.objectContaining({ revisionNo: 0 }));
    expect(seen.contractNo).toBe("บ.9996/2569");
    expect(seen.customerId).toBe(customer.id);
    expect(seen.revisions).toBe(1);
    expect(seen.note).toBe("แก้ไขหมายเหตุ");
    expect(seen.refs).toEqual(["อ้างอิงใหม่"]);
  });
  it("ลบเอกสารการเปลี่ยนแปลงฉบับล่าสุด: ฉบับก่อนหน้ากลับมามีผล core ผูกกลับ หัวสัญญากลับค่าเดิม, ต้นฉบับลบไม่ได้ แล้ว rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const seg = await db.fiberSegment.findFirstOrThrow({
      where: { coreAssignments: { some: { status: "FREE", coreNumber: { in: [1, 2, 3] } } } },
      select: { id: true, nodeA: true, nodeB: true, distanceKm: true, coreAssignments: { where: { status: "FREE" }, select: { coreNumber: true }, orderBy: { coreNumber: "asc" }, take: 1 } },
    });
    const freeNo = seg.coreAssignments[0].coreNumber!;
    const before = { contracts: await db.contract.count(), audit: await db.auditLog.count(), cores: await db.coreAssignment.count() };
    const df = (cores: string) =>
      line({ serviceType: "DARK_FIBER", origin: seg.nodeA, destination: seg.nodeB, distanceKm: seg.distanceKm.toString(), quantity: cores, coreNumbers: String(freeNo), fiberSegmentId: seg.id });
    const rev0: RevisionDraft = {
      revisionType: "ORIGINAL",
      signedDate: "01/10/2569",
      documentRefs: "",
      note: "",
      guaranteeAmount: "",
      phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines: [df("2")] }],
    };
    const h = parseHeader({ contractNo: "บ.9996/2569", customerId: customer.id, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
    const r0 = parseRevision(rev0);
    const r1 = parseRevision({ ...rev0, revisionType: "AMENDMENT", phases: [{ effectiveStart: "01/01/2570", effectiveEnd: "31/12/2573", lines: [df("3")] }] });
    if (!h.ok || !r0.ok || !r1.ok) throw new Error("parse failed");

    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const created = await createContractTx(tx, h.data, r0.data, TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        const header0 = await tx.contract.findUniqueOrThrow({ where: { id: created.id }, select: { endDate: true, guaranteeAmount: true } });
        await reviseContractTx(tx, created.id, r1.data, TODAY);
        const original = await deleteRevisionTx(tx, created.id, 0, TODAY);
        const removed = await deleteRevisionTx(tx, created.id, 1, TODAY);
        const k = await tx.contract.findUniqueOrThrow({
          where: { id: created.id },
          include: { revisions: { include: { phases: { include: { lineItems: { include: { coreAssignments: true } } } } } } },
        });
        seen = {
          original,
          removed,
          revisions: k.revisions.map((r) => r.revisionNo),
          cores: k.revisions[0].phases[0].lineItems[0].coreAssignments.map((c) => [c.coreNumber, c.status]),
          contractCores: await tx.coreAssignment.count({ where: { serviceLineItem: { phase: { revision: { contractId: created.id } } } } }),
          header: [k.endDate?.toISOString(), k.guaranteeAmount?.toString()],
          header0: [header0.endDate?.toISOString(), header0.guaranteeAmount?.toString()],
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    expect(seen.original).toEqual({ message: ONLY_LATEST });
    expect(seen.removed).toEqual({ id: expect.any(String), previousNo: 0, fileKeys: [] });
    expect(seen.revisions).toEqual([0]);
    expect((seen.cores as [number | null, string][]).sort()).toEqual(
      [
        [freeNo, "IN_USE"],
        [null, "PENDING"],
      ].sort(),
    );
    expect(seen.contractCores).toBe(2);
    expect(seen.header).toEqual(seen.header0);

    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.auditLog.count()).toBe(before.audit);
    expect(await db.coreAssignment.count()).toBe(before.cores);
  });
  it("แก้ข้อมูลหัวสัญญา: เปลี่ยนเลขที่/หมายเหตุได้ ไม่แตะฉบับ, เลขซ้ำ/คู่ใช้ร่วมเป็นบริษัทไม่ได้, บันทึกประวัติ แล้ว rollback", async () => {
    const [customer, partner] = await db.customer.findMany({ select: { id: true }, take: 2 });
    const other = await db.contract.findFirstOrThrow({ select: { contractNo: true } });
    const before = { contracts: await db.contract.count(), audit: await db.auditLog.count() };
    const rev0: RevisionDraft = {
      revisionType: "ORIGINAL",
      signedDate: "01/10/2569",
      documentRefs: "",
      note: "",
      guaranteeAmount: "",
      phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines: [line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1", sharedWith: [partner.id] })] }],
    };
    const header = { contractNo: "บ.9995/2569", customerId: customer.id, guaranteeType: "E_LG" as const, regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" };
    const h = parseHeader(header);
    const r0 = parseRevision(rev0);
    const renamed = parseHeader({ ...header, contractNo: "บ.9994/2569", guaranteeType: "CASH", note: "แก้หมายเหตุ" });
    const dup = parseHeader({ ...header, contractNo: other.contractNo });
    const toPartner = parseHeader({ ...header, customerId: partner.id });
    if (!h.ok || !r0.ok || !renamed.ok || !dup.ok || !toPartner.ok) throw new Error("parse failed");

    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const created = await createContractTx(tx, h.data, r0.data, TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        const revs = await tx.contractRevision.count({ where: { contractId: created.id } });
        const audit0 = await tx.auditLog.count();
        const ok = await updateContractHeaderTx(tx, created.id, renamed.data);
        const k = await tx.contract.findUniqueOrThrow({ where: { id: created.id }, select: { contractNo: true, guaranteeType: true, note: true } });
        seen = {
          ok,
          k,
          revs: [revs, await tx.contractRevision.count({ where: { contractId: created.id } })],
          fields: (await tx.auditLog.findMany({ where: { entity: "Contract", entityId: created.id, field: { not: null } }, select: { field: true } })).map((a) => a.field).sort(),
          logged: (await tx.auditLog.count()) - audit0,
          dup: await updateContractHeaderTx(tx, created.id, dup.data),
          toPartner: await updateContractHeaderTx(tx, created.id, toPartner.data),
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    expect(seen.ok).toEqual({ id: expect.any(String) });
    expect(seen.k).toEqual({ contractNo: "บ.9994/2569", guaranteeType: "CASH", note: "แก้หมายเหตุ" });
    expect(seen.revs).toEqual([1, 1]);
    expect(seen.fields).toEqual(["contractNo", "guaranteeType", "note"]);
    expect(seen.logged).toBe(3);
    expect(seen.dup).toEqual({ errors: { contractNo: "เลขที่สัญญานี้มีในระบบแล้ว" } });
    expect(seen.toPartner).toEqual({ errors: { customerId: CUSTOMER_IS_PARTNER } });

    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.auditLog.count()).toBe(before.audit);
  });
  it("ลบสัญญาที่บันทึกผิด: ลบทุกฉบับ/รายการ, core ที่มีเลขกลับเป็นว่าง, รอระบุถูกลบ แล้ว rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const seg = await db.fiberSegment.findFirstOrThrow({
      where: { coreAssignments: { some: { status: "FREE", coreNumber: { in: [1, 2, 3] } } } },
      select: { id: true, nodeA: true, nodeB: true, distanceKm: true, coreAssignments: { where: { status: "FREE" }, select: { id: true, coreNumber: true }, orderBy: { coreNumber: "asc" }, take: 1 } },
    });
    const free = seg.coreAssignments[0];
    const before = { contracts: await db.contract.count(), audit: await db.auditLog.count(), cores: await db.coreAssignment.count() };
    const rev0: RevisionDraft = {
      revisionType: "ORIGINAL",
      signedDate: "01/10/2569",
      documentRefs: "",
      note: "",
      guaranteeAmount: "",
      phases: [
        {
          effectiveStart: "01/10/2569",
          effectiveEnd: "30/09/2572",
          lines: [
            line({
              serviceType: "DARK_FIBER",
              origin: seg.nodeA,
              destination: seg.nodeB,
              distanceKm: seg.distanceKm.toString(),
              quantity: "2",
              coreNumbers: String(free.coreNumber),
              fiberSegmentId: seg.id,
            }),
          ],
        },
      ],
    };
    const h = parseHeader({ contractNo: "บ.9993/2569", customerId: customer.id, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
    const r0 = parseRevision(rev0);
    const r1 = parseRevision({ ...rev0, revisionType: "AMENDMENT", phases: [{ ...rev0.phases[0], effectiveStart: "01/01/2570" }] });
    if (!h.ok || !r0.ok || !r1.ok) throw new Error("parse failed");

    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const created = await createContractTx(tx, h.data, r0.data, TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        await reviseContractTx(tx, created.id, r1.data, TODAY);
        const coresWithContract = await tx.coreAssignment.count();
        const out = await deleteContractsTx(tx, [created.id]);
        seen = {
          out,
          gone: await tx.contract.findUnique({ where: { id: created.id } }),
          freed: await tx.coreAssignment.findUniqueOrThrow({ where: { id: free.id }, select: { status: true, serviceLineItemId: true } }),
          coresDelta: (await tx.coreAssignment.count()) - coresWithContract,
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    expect(seen.out).toMatchObject({ contracts: 1, revisions: 2, lineItems: 2, coresReleased: 1, documents: 0, fileKeys: [] });
    expect(seen.gone).toBeNull();
    expect(seen.freed).toEqual({ status: "FREE", serviceLineItemId: null });
    // รอระบุ 1 แถวถูกลบ
    expect(seen.coresDelta).toBe(-1);

    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.auditLog.count()).toBe(before.audit);
    expect(await db.coreAssignment.count()).toBe(before.cores);
  });
});
