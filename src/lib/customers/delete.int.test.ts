/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db } from "@/lib/db";
import { deleteCustomerCascade, findSharedContracts } from "./delete";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };

const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

describe.skipIf(!reachable)("deleteCustomerCascade (DB)", () => {
  afterAll(() => db.$disconnect());

  it("ลบลูกค้าที่มีสัญญาพร้อมข้อมูลที่ผูก บันทึก audit ทุกแถว ปล่อย core คืน แล้ว rollback ได้ครบ", async () => {
    // ลูกค้าที่มีรายการบริการผูกช่วงสายมากที่สุด
    const customers = await db.customer.findMany({
      select: { id: true, contracts: { select: { revisions: { select: { phases: { select: { _count: { select: { lineItems: true } } } } } } } } },
    });
    const count = (c: (typeof customers)[number]) =>
      c.contracts.flatMap((k) => k.revisions.flatMap((r) => r.phases.map((p) => p._count.lineItems))).reduce((a, b) => a + b, 0);
    const target = customers.sort((a, b) => count(b) - count(a))[0];
    expect(count(target)).toBeGreaterThan(0);

    const before = { customers: await db.customer.count(), contracts: await db.contract.count(), audit: await db.auditLog.count() };
    const lineItemIds = (
      await db.serviceLineItem.findMany({ where: { phase: { revision: { contract: { customerId: target.id } } } }, select: { id: true } })
    ).map((x) => x.id);
    const numberedCores = await db.coreAssignment.count({ where: { serviceLineItemId: { in: lineItemIds }, coreNumber: { not: null } } });

    let seen: Record<string, unknown> = {};
    await expect(
      auditedTransaction(kbt, async (tx) => {
        const summary = await deleteCustomerCascade(tx, target.id);
        seen = {
          summary,
          customerGone: (await tx.customer.findUnique({ where: { id: target.id } })) === null,
          contractsLeft: await tx.contract.count({ where: { customerId: target.id } }),
          linkedCoresLeft: await tx.coreAssignment.count({ where: { serviceLineItemId: { in: lineItemIds } } }),
          auditEntities: (await tx.auditLog.findMany({ where: { actor: "test-kbt" }, select: { entity: true }, distinct: ["entity"] })).map((x) => x.entity),
        };
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    expect(seen.customerGone).toBe(true);
    expect(seen.contractsLeft).toBe(0);
    expect(seen.linkedCoresLeft).toBe(0);
    expect(seen.summary).toMatchObject({ lineItems: lineItemIds.length, coresReleased: numberedCores });
    expect(seen.auditEntities).toEqual(expect.arrayContaining(["Customer", "Contract", "ContractRevision", "RevisionPhase", "ServiceLineItem"]));

    // rollback แล้วกลับมาครบ
    expect(await db.customer.count()).toBe(before.customers);
    expect(await db.contract.count()).toBe(before.contracts);
    expect(await db.auditLog.count()).toBe(before.audit);
  });

  it("ไม่พบลูกค้า → null", async () => {
    await expect(
      auditedTransaction(kbt, async (tx) => {
        expect(await deleteCustomerCascade(tx, "no-such-id")).toBeNull();
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
  });
  it("findSharedContracts: สัญญาของรายอื่นที่มีคู่สัญญานี้ในกลุ่มใช้ร่วม — ไม่ซ้ำสัญญา ไม่นับสัญญาของตัวเอง", async () => {
    const owners = await db.customer.findMany({
      where: { contracts: { some: { revisions: { some: {} } } } },
      select: { id: true, companyName: true, contracts: { select: { contractNo: true, revisions: { select: { id: true } } } } },
      take: 2,
    });
    expect(owners.length).toBe(2);
    const [a, b] = owners;
    const bContract = b.contracts[0];
    let seen: Awaited<ReturnType<typeof findSharedContracts>> = [];
    let before: Awaited<ReturnType<typeof findSharedContracts>> = [];
    await expect(
      auditedTransaction(kbt, async (tx) => {
        before = await findSharedContracts(tx, a.id);
        // a อยู่ในกลุ่มใช้ร่วมของสัญญา b (ทุก revision) + ของสัญญาตัวเอง (ต้องไม่นับ)
        for (const r of bContract.revisions) await tx.revisionSharePartner.create({ data: { revisionId: r.id, customerId: a.id } });
        await tx.revisionSharePartner.create({ data: { revisionId: a.contracts[0].revisions[0].id, customerId: a.id } });
        seen = await findSharedContracts(tx, a.id);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);
    const added = seen.filter((x) => !before.some((y) => y.contractNo === x.contractNo));
    expect(added).toEqual([{ contractNo: bContract.contractNo, companyName: b.companyName }]);
    expect(seen.some((x) => a.contracts.some((k) => k.contractNo === x.contractNo))).toBe(false);
    expect(await findSharedContracts(db, a.id)).toEqual(before);
  });
});
