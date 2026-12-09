/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db } from "@/lib/db";
import { cancelContractTx, reactivateContractTx, releaseDueCancellationsTx } from "./cancel";
import { createContractTx } from "./save";
import { emptyLine, parseHeader, parseRevision, type LineDraft } from "./validate";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const TODAY = "2026-11-10";
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
const line = (o: Partial<LineDraft>): LineDraft => ({ ...emptyLine(o.serviceType ?? ""), ...o });
const day = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? null;

describe.skipIf(!reachable)("ยกเลิกสัญญา (DB)", () => {
  afterAll(() => db.$disconnect());

  it("ยกเลิกล่วงหน้า: core ยังใช้อยู่จนถึงวันมีผล แล้วงานประจำวันคืนให้; กลับมาใช้งานได้; ยกเลิกย้อนหลังคืนทันที แล้ว rollback", async () => {
    const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
    const seg = await db.fiberSegment.findFirstOrThrow({
      where: { coreAssignments: { some: { status: "FREE", coreNumber: { in: [1, 2, 3] } } } },
      select: { id: true, nodeA: true, nodeB: true, distanceKm: true, coreAssignments: { where: { status: "FREE" }, select: { id: true, coreNumber: true }, orderBy: { coreNumber: "asc" }, take: 1 } },
    });
    const free = seg.coreAssignments[0];
    const before = { contracts: await db.contract.count(), audit: await db.auditLog.count(), cores: await db.coreAssignment.count() };
    const h = parseHeader({ contractNo: "บ.9992/2569", customerId: customer.id, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
    const r0 = parseRevision({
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
    });
    if (!h.ok || !r0.ok) throw new Error("parse failed");

    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const created = await createContractTx(tx, h.data, r0.data, TODAY);
        if (!("id" in created)) throw new Error(JSON.stringify(created));
        const owned = () => tx.coreAssignment.findMany({ where: { serviceLineItem: { phase: { revision: { contractId: created.id } } } }, select: { coreNumber: true, status: true } });
        const contract = () => tx.contract.findUniqueOrThrow({ where: { id: created.id }, select: { status: true, endDate: true, cancelledFrom: true, coresReleasedAt: true } });
        const freeCore = () => tx.coreAssignment.findUniqueOrThrow({ where: { id: free.id }, select: { status: true } });

        const future = await cancelContractTx(tx, created.id, "2027-01-01", "กฟภ. 1234/2569", TODAY);
        const afterCancel = { k: await contract(), cores: (await owned()).length };
        const again = await cancelContractTx(tx, created.id, "2027-01-01", null, TODAY);
        const notYet = await releaseDueCancellationsTx(tx, "2026-12-31");
        const stillOwned = (await owned()).length;
        await releaseDueCancellationsTx(tx, "2027-01-01");
        const afterRelease = { k: await contract(), cores: (await owned()).length, free: await freeCore() };

        const back = await reactivateContractTx(tx, created.id, TODAY);
        const afterBack = { k: await contract(), cores: (await owned()).map((c) => [c.coreNumber, c.status]) };

        const past = await cancelContractTx(tx, created.id, "2026-11-01", null, TODAY);
        const afterPast = { cores: (await owned()).length, free: await freeCore() };
        seen = { future, afterCancel, again, notYet, stillOwned, afterRelease, back, afterBack, past, afterPast };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    const s = seen as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    // ยกเลิกล่วงหน้า: สถานะยกเลิก วันสิ้นสุด = วันก่อนวันมีผล core ยังผูกอยู่
    expect(s.future).toEqual({ ok: true, released: false });
    expect(s.afterCancel.k.status).toBe("CANCELLED");
    expect(day(s.afterCancel.k.endDate)).toBe("2026-12-31");
    expect(day(s.afterCancel.k.cancelledFrom)).toBe("2027-01-01");
    expect(s.afterCancel.cores).toBe(2);
    expect(s.again).toEqual({ message: "สัญญานี้ถูกยกเลิกแล้ว" });
    // งานประจำวัน: ก่อนถึงวันไม่คืน ถึงวันแล้วคืน (มีเลข → ว่าง, รอระบุ → ลบ)
    expect(s.stillOwned).toBe(2);
    expect(s.afterRelease.cores).toBe(0);
    expect(s.afterRelease.free).toEqual({ status: "FREE" });
    expect(s.afterRelease.k.coresReleasedAt).not.toBeNull();
    // กลับมาใช้งาน: วันสิ้นสุดเดิม, core จองเลขเดิมคืน + รอระบุ
    expect(s.back).toEqual({ ok: true });
    expect(s.afterBack.k.status).toBe("ACTIVE");
    expect(day(s.afterBack.k.endDate)).toBe("2029-09-30");
    expect((s.afterBack.cores as [number | null, string][]).sort()).toEqual(
      [
        [free.coreNumber, "IN_USE"],
        [null, "PENDING"],
      ].sort(),
    );
    // ยกเลิกย้อนหลัง → คืน core ทันที
    expect(s.past).toEqual({ ok: true, released: true });
    expect(s.afterPast.cores).toBe(0);
    expect(s.afterPast.free).toEqual({ status: "FREE" });

    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.auditLog.count()).toBe(before.audit);
    expect(await db.coreAssignment.count()).toBe(before.cores);
  });
});
