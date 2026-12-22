/**
 * Integration test กับฐานข้อมูลจริง — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 * ใบเสนอที่พิมพ์ต้นทาง/ปลายทางใหม่ ต้องสร้างเส้นทางในทะเบียน Fiber/Bandwidth/ท่อ และผูกกลับรายการ
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db } from "@/lib/db";
import { emptyLine, type LineDraft } from "@/lib/contracts/validate";
import { createQuotationTx } from "./save";
import { emptyQuotation, parseQuotation } from "./validate";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
const line = (o: Partial<LineDraft> & Pick<LineDraft, "serviceType">): LineDraft => ({ ...emptyLine(o.serviceType), ...o });

describe.skipIf(!reachable)("ใบเสนอสร้างเส้นทางใหม่ (DB)", () => {
  afterAll(() => db.$disconnect());

  it("พิมพ์เส้นทางใหม่ → สร้าง Fiber/Bandwidth/ท่อ และผูก id; พิมพ์ซ้ำใช้เส้นเดียว; rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const before = { seg: await db.fiberSegment.count(), bw: await db.bandwidthRoute.count(), duct: await db.conduitRoute.count() };
    const draft = {
      ...emptyQuotation(customer.id),
      contractEnd: "31/12/2572",
      phases: [
        {
          effectiveStart: "01/01/2569",
          effectiveEnd: "31/12/2572",
          sectionNotes: {},
          lines: [
            line({ serviceType: "DARK_FIBER", cableType: "ADSS", origin: "สฟฟ.ทดสอบ-ก", destination: "สฟฟ.ทดสอบ-ข", quantity: "2", distanceKm: "10" }),
            line({ serviceType: "DARK_FIBER", cableType: "ADSS", origin: "สฟฟ.ทดสอบ-ข", destination: "สฟฟ.ทดสอบ-ก", quantity: "2", distanceKm: "10" }),
            line({ serviceType: "BANDWIDTH", origin: "สฟฟ.ทดสอบ-ค", destination: "สฟฟ.ทดสอบ-ง", quantity: "100", circuitCount: "1" }),
            line({ serviceType: "CONDUIT", origin: "จุดทดสอบ-จ", destination: "จุดทดสอบ-ฉ", quantity: "1", distanceKm: "3" }),
          ],
        },
      ],
    };
    const r = parseQuotation(draft);
    if (!r.ok) throw new Error(JSON.stringify(r.errors));

    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const out = await createQuotationTx(tx, r.data);
        if (!("id" in out)) throw new Error(JSON.stringify(out));
        const lines = await tx.quotationLine.findMany({ where: { phase: { quotationId: out.id } }, orderBy: { lineNo: "asc" } });
        seen = {
          lines,
          seg: (await tx.fiberSegment.count()) - before.seg,
          bw: (await tx.bandwidthRoute.count()) - before.bw,
          duct: (await tx.conduitRoute.count()) - before.duct,
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    const lines = seen.lines as { fiberSegmentId: string | null; bandwidthRouteId: string | null; conduitRouteId: string | null }[];
    expect(lines[0].fiberSegmentId).toBeTruthy();
    expect(lines[1].fiberSegmentId).toBe(lines[0].fiberSegmentId); // ทิศกลับกัน = เส้นเดียวกัน
    expect(lines[2].bandwidthRouteId).toBeTruthy();
    expect(lines[3].conduitRouteId).toBeTruthy();
    expect(seen).toMatchObject({ seg: 1, bw: 1, duct: 1 });
    // rollback แล้วไม่เหลืออะไร
    expect({ seg: await db.fiberSegment.count(), bw: await db.bandwidthRoute.count(), duct: await db.conduitRoute.count() }).toEqual(before);
  });

  it("ใบเสนอแก้ไขสัญญาเดิม: บันทึกประเภท+สัญญาเดิม; สัญญาของบริษัทอื่นถูกปฏิเสธ; rollback", async () => {
    const contract = await db.contract.findFirstOrThrow({ select: { id: true, customerId: true } });
    const other = await db.customer.findFirstOrThrow({ where: { id: { not: contract.customerId } }, select: { id: true } });
    const phases = [{ effectiveStart: "01/01/2569", effectiveEnd: "31/12/2572", sectionNotes: {}, lines: [line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1" })] }];
    const mk = (customerId: string, extra: Partial<ReturnType<typeof emptyQuotation>>) => {
      const r = parseQuotation({ ...emptyQuotation(customerId), revisionType: "ATTACHMENT_CHANGE", baseContractId: contract.id, phases, ...extra });
      if (!r.ok) throw new Error(JSON.stringify(r.errors));
      return r.data;
    };
    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const bad = await createQuotationTx(tx, mk(other.id, {}));
        const ok = await createQuotationTx(tx, mk(contract.customerId, {}));
        if (!("id" in ok)) throw new Error(JSON.stringify(ok));
        seen = { bad, row: await tx.quotation.findUniqueOrThrow({ where: { id: ok.id }, select: { revisionType: true, baseContractId: true, contractEnd: true } }) };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(seen.bad).toEqual({ errors: { baseContractId: "สัญญานี้เป็นของบริษัทอื่น" } });
    expect(seen.row).toEqual({ revisionType: "ATTACHMENT_CHANGE", baseContractId: contract.id, contractEnd: null });
  });

  it("ฉบับล่าสุดเป็นเอกสารแนบท้าย → ใบเสนอแบบข้อตกลงแก้ไขถูกปฏิเสธ แต่เอกสารแนบท้ายต่อได้", async () => {
    const rev = await db.contractRevision.findFirst({ where: { revisionType: "ATTACHMENT_CHANGE" }, orderBy: { revisionNo: "desc" }, select: { contractId: true, contract: { select: { customerId: true, revisions: { orderBy: { revisionNo: "desc" }, take: 1, select: { revisionType: true } } } } } });
    const c = rev && rev.contract.revisions[0]?.revisionType === "ATTACHMENT_CHANGE" ? rev : null;
    if (!c) return; // ไม่มีสัญญาตัวอย่างที่ฉบับล่าสุดเป็นเอกสารแนบท้าย
    const phases = [{ effectiveStart: "01/01/2569", effectiveEnd: "31/12/2572", sectionNotes: {}, lines: [line({ serviceType: "SITE", origin: "สฟฟ.ทดสอบ", quantity: "1" })] }];
    const mk = (revisionType: "AMENDMENT" | "ATTACHMENT_CHANGE") => {
      const r = parseQuotation({ ...emptyQuotation(c.contract.customerId), revisionType, baseContractId: c.contractId, phases });
      if (!r.ok) throw new Error(JSON.stringify(r.errors));
      return r.data;
    };
    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        seen = { bad: await createQuotationTx(tx, mk("AMENDMENT")), ok: await createQuotationTx(tx, mk("ATTACHMENT_CHANGE")) };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    expect(seen.bad).toEqual({ errors: { revisionType: "ฉบับล่าสุดของสัญญานี้เป็นเอกสารแนบท้าย — ต้องทำเป็นเอกสารแนบท้ายต่อ" } });
    expect(seen.ok).toHaveProperty("id");
  });

  it("แก้ไขสัญญาเดิมต้องเลือกสัญญา", () => {
    const r = parseQuotation({ ...emptyQuotation("c"), revisionType: "AMENDMENT" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors.baseContractId).toBe("เลือกสัญญาที่จะแก้ไข");
  });
});
