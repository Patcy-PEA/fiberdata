/**
 * Integration test กับฐานข้อมูลจริง (ต้องเปิด PostgreSQL + seed แล้ว) — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้
 * เส้นทาง Bandwidth ฝั่งสัญญา: จับคู่/สร้างเส้นทางตอนบันทึก, revise คง id, id ที่ไม่มี → error, เส้นที่ซ่อนถูกนำกลับมาใช้
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { createContractTx, reviseContractTx } from "@/lib/contracts/save";
import { emptyLine, parseHeader, parseRevision, type LineDraft } from "@/lib/contracts/validate";
import { db, type TX } from "@/lib/db";
import { createRouteTx, deleteRouteTx, updateRouteTx } from "./save";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };
const TODAY = "2026-11-10";
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

const A = "ทดสอบเส้นทาง BW ก (ตัวอย่าง)";
const B = "ทดสอบเส้นทาง BW ข (ตัวอย่าง)";
const bw = (o: Partial<LineDraft>): LineDraft => ({ ...emptyLine("BANDWIDTH"), origin: A, destination: B, quantity: "100", circuitCount: "1", ...o });
const rev = (type: "ORIGINAL" | "AMENDMENT", start: string, lines: LineDraft[]) => {
  const r = parseRevision({ revisionType: type, signedDate: "01/10/2569", documentRefs: "", note: "", guaranteeAmount: "", phases: [{ effectiveStart: start, effectiveEnd: "30/09/2572", lines }] });
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.data;
};
const header = (customerId: string, contractNo: string) => {
  const h = parseHeader({ contractNo, customerId, guaranteeType: "E_LG", regionIds: [], autoRenewYears: "", paymentDays: "", note: "ตัวอย่างสำหรับทดสอบ" });
  if (!h.ok) throw new Error("parse failed");
  return h.data;
};
const create = async (tx: TX, customerId: string, contractNo: string, lines: LineDraft[]) => {
  const out = await createContractTx(tx, header(customerId, contractNo), rev("ORIGINAL", "01/10/2569", lines), TODAY);
  if (!("id" in out)) throw new Error(JSON.stringify(out));
  return out.id;
};
const linesOf = (tx: TX, contractId: string) => tx.serviceLineItem.findMany({ where: { phase: { revision: { contractId } } }, orderBy: [{ phase: { revision: { revisionNo: "asc" } } }, { lineNo: "asc" }] });
const routeInput = (origin: string, destination: string | null) => ({ origin, destination, originSiteId: null, destinationSiteId: null, regionId: null, province: null, district: null, note: null });

async function rolledBack(fn: (tx: TX, customerId: string) => Promise<void>) {
  const customer = await db.customer.findFirstOrThrow({ select: { id: true } });
  await expect(
    auditedTransaction(kbt, async (tx) => {
      await fn(tx, customer.id);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

describe.skipIf(!reachable)("เส้นทาง Bandwidth × สัญญา (DB)", () => {
  afterAll(() => db.$disconnect());

  it("บันทึกสัญญาที่มีรายการ BANDWIDTH ใหม่ → สร้างเส้นทางและผูก id", async () => {
    await rolledBack(async (tx, customerId) => {
      const before = await tx.bandwidthRoute.count();
      const id = await create(tx, customerId, "บ.9981/2569", [bw({})]);
      const [l] = await linesOf(tx, id);
      expect(l.bandwidthRouteId).toBeTruthy();
      const route = await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: l.bandwidthRouteId! } });
      expect(route).toMatchObject({ origin: A, destination: B, deletedAt: null, note: "สร้างจากสัญญา บ.9981/2569" });
      expect(await tx.bandwidthRoute.count()).toBe(before + 1);
    });
  });

  it("สัญญาสองฉบับ A→B และ B→A ใช้เส้นทางเดียวกัน", async () => {
    await rolledBack(async (tx, customerId) => {
      const before = await tx.bandwidthRoute.count();
      const a = await create(tx, customerId, "บ.9981/2569", [bw({})]);
      const b = await create(tx, customerId, "บ.9982/2569", [bw({ origin: ` ${B} `, destination: A.toUpperCase() })]);
      expect((await linesOf(tx, b))[0].bandwidthRouteId).toBe((await linesOf(tx, a))[0].bandwidthRouteId);
      expect(await tx.bandwidthRoute.count()).toBe(before + 1);
    });
  });

  it("revise คง bandwidthRouteId ของรายการเดิมและไม่แก้ข้อความต้นทาง/ปลายทางในฉบับเก่า", async () => {
    await rolledBack(async (tx, customerId) => {
      const id = await create(tx, customerId, "บ.9981/2569", [bw({})]);
      const [first] = await linesOf(tx, id);
      const routeId = first.bandwidthRouteId!;
      expect(await updateRouteTx(tx, routeId, routeInput("ชื่อใหม่ (ตัวอย่าง)", B))).toEqual({ ok: true });
      // ฟอร์มส่ง bandwidthRouteId กลับมาพร้อมข้อความเดิมของรายการ
      const out = await reviseContractTx(tx, id, rev("AMENDMENT", "01/01/2570", [bw({ bandwidthRouteId: routeId, quantity: "200" })]), TODAY);
      expect(out).toMatchObject({ revisionNo: 1 });
      const all = await linesOf(tx, id);
      expect(all).toHaveLength(2);
      expect(all.map((l) => l.bandwidthRouteId)).toEqual([routeId, routeId]);
      expect(all[0].origin).toBe(A);
      expect(all[1].origin).toBe(A);
      expect(await tx.bandwidthRoute.count({ where: { OR: [{ origin: A }, { destination: A }] } })).toBe(0); // ไม่สร้างเส้นใหม่ตามข้อความเก่า
    });
  });

  it("bandwidthRouteId ที่ไม่มีอยู่หรือถูกซ่อน → error ตามฟิลด์ ไม่เขียนอะไร", async () => {
    await rolledBack(async (tx, customerId) => {
      const before = await tx.bandwidthRoute.count();
      const missing = await createContractTx(tx, header(customerId, "บ.9981/2569"), rev("ORIGINAL", "01/10/2569", [bw({ bandwidthRouteId: "no-such-route" })]), TODAY);
      expect(missing).toMatchObject({ errors: { "phases.0.lines.0.bandwidthRouteId": expect.any(String) } });

      const made = await createRouteTx(tx, routeInput(A, B), "t");
      if (!("ok" in made)) throw new Error("สร้างเส้นทางไม่สำเร็จ");
      await create(tx, customerId, "บ.9982/2569", [bw({ bandwidthRouteId: made.id })]); // ผูกไว้ → ลบแล้วถูกซ่อน
      expect(await deleteRouteTx(tx, made.id)).toMatchObject({ ok: true, hidden: true });
      const hidden = await createContractTx(tx, header(customerId, "บ.9983/2569"), rev("ORIGINAL", "01/10/2569", [bw({ bandwidthRouteId: made.id })]), TODAY);
      expect(hidden).toMatchObject({ errors: { "phases.0.lines.0.bandwidthRouteId": expect.any(String) } });
      expect(await tx.contract.count({ where: { contractNo: { in: ["บ.9981/2569", "บ.9983/2569"] } } })).toBe(0);
      expect(await tx.bandwidthRoute.count()).toBe(before + 1);
    });
  });

  it("เส้นทางที่ซ่อนถูกนำกลับมาใช้เมื่อสัญญาใหม่จับคู่ key เดียวกัน", async () => {
    await rolledBack(async (tx, customerId) => {
      const made = await createRouteTx(tx, routeInput(A, B), "t");
      if (!("ok" in made)) throw new Error("สร้างเส้นทางไม่สำเร็จ");
      await tx.bandwidthRoute.update({ where: { id: made.id }, data: { deletedAt: new Date() } });
      const before = await tx.bandwidthRoute.count();
      const id = await create(tx, customerId, "บ.9981/2569", [bw({ origin: B, destination: A })]);
      expect((await linesOf(tx, id))[0].bandwidthRouteId).toBe(made.id);
      expect((await tx.bandwidthRoute.findUniqueOrThrow({ where: { id: made.id } })).deletedAt).toBeNull();
      expect(await tx.bandwidthRoute.count()).toBe(before);
    });
  });

  it("รายการที่ไม่ใช่ BANDWIDTH ไม่เก็บ bandwidthRouteId", () => {
    const r = parseRevision({ revisionType: "ORIGINAL", signedDate: "01/10/2569", documentRefs: "", note: "", guaranteeAmount: "", phases: [{ effectiveStart: "01/10/2569", effectiveEnd: "30/09/2572", lines: [{ ...emptyLine("SITE"), origin: "ก", quantity: "1", bandwidthRouteId: "x" }] }] });
    expect(r.ok && r.data.phases[0].lines[0].bandwidthRouteId).toBeNull();
  });
});
