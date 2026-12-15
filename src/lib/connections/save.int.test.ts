/** Integration test กับฐานข้อมูลจริง — rollback ทุกครั้ง ไม่ทิ้งข้อมูลไว้ */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db } from "@/lib/db";
import { attachConnectionFilesTx, deleteConnectionFileTx, updateConnectionFileTx } from "./files";
import { deleteConnectionTx, reopenConnectionTx, saveConnectionTx, sendConnectionTx } from "./save";
import { emptyConnection, emptyConnectionLine, parseConnection } from "./validate";

class Rollback extends Error {}
const actor = { actor: "test-kdS", role: "TECH" as const, reason: "integration test" };
const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);
const NO_SIG = { pea: undefined, company: undefined };

/** รันใน transaction แล้ว rollback เสมอ — คืนผลที่ callback return */
async function sandbox<T>(fn: (tx: Parameters<Parameters<typeof auditedTransaction>[1]>[0]) => Promise<T>): Promise<T> {
  let out!: T;
  await auditedTransaction(actor, async (tx) => {
    out = await fn(tx);
    throw new Rollback();
  }).catch((e: unknown) => {
    if (!(e instanceof Rollback)) throw e;
  });
  return out;
}

describe.skipIf(!reachable)("ใบยืนยันการเชื่อมต่อ (DB)", () => {
  afterAll(() => db.$disconnect());

  it("ร่าง → ส่ง (ล็อก + แจ้ง กบท.) → แก้ตรง ๆ ไม่ได้ → ถอนกลับ → ลบได้; ส่งซ้ำไม่ได้", async () => {
    const region = await db.region.findFirstOrThrow({ select: { id: true } });
    const r = await sandbox(async (tx) => {
      const draft = {
        ...emptyConnection("2026-12-15"),
        regionId: region.id,
        provinceName: "จังหวัดทดสอบ",
        siteName: "สถานีทดสอบ",
        companyName: "บริษัททดสอบ จำกัด",
        repName: "ผู้แทน",
        visitDate: "2026-12-20",
        certified: true,
        lines: [{ ...emptyConnectionLine("DARK_FIBER"), origin: "ก", destination: "ข", quantity: "2", distanceKm: "5", identifiers: "1-2" }],
      };
      const p = parseConnection(draft, "send");
      if (!p.ok) throw new Error("parse ต้องผ่าน");
      const saved = await saveConnectionTx(tx, null, p.data, NO_SIG, "u1");
      if (!("id" in saved)) throw new Error(saved.message);
      const summary = { companyName: "บริษัททดสอบ จำกัด", regionCode: "x", provinceName: "จังหวัดทดสอบ", lineCount: 1 };
      const sent = await sendConnectionTx(tx, saved.id, summary, new Date("2026-12-16T03:00:00Z"));
      const edit = await saveConnectionTx(tx, saved.id, p.data, NO_SIG, "u1");
      const sentAgain = await sendConnectionTx(tx, saved.id, summary, new Date());
      const notifs = await tx.notification.count({ where: { dedupeKey: { startsWith: `connection-sent:${saved.id}:` } } });
      const delSent = await deleteConnectionTx(tx, saved.id);
      const reopened = await reopenConnectionTx(tx, saved.id);
      const notifsAfter = await tx.notification.count({ where: { dedupeKey: { startsWith: `connection-sent:${saved.id}:` } } });
      const lines = await tx.connectionLine.count({ where: { confirmationId: saved.id } });
      const del = await deleteConnectionTx(tx, saved.id);
      return { sent, edit, sentAgain, notifs, delSent, reopened, notifsAfter, lines, del };
    });
    expect(r.sent).toEqual({ ok: true });
    expect(r.edit).toMatchObject({ message: expect.stringContaining("ส่งให้ กบท. แล้ว") });
    expect(r.sentAgain).toMatchObject({ message: expect.any(String) });
    expect(r.notifs).toBe(1);
    expect(r.delSent).toMatchObject({ message: expect.stringContaining("เฉพาะใบที่ยังเป็นร่าง") });
    expect(r.reopened).toEqual({ ok: true });
    expect(r.notifsAfter).toBe(0);
    expect(r.lines).toBe(1);
    expect(r.del).toEqual({ keys: [] });
  });

  it("ไฟล์แนบ: แนบ/แก้คำอธิบาย/ลบได้ตอนเป็นร่าง, ส่งแล้วล็อก, ลบใบแล้วคืน fileKey ให้ลบไฟล์จริง", async () => {
    const region = await db.region.findFirstOrThrow({ select: { id: true } });
    const r = await sandbox(async (tx) => {
      const draft = {
        ...emptyConnection("2026-12-15"),
        regionId: region.id,
        provinceName: "จังหวัดทดสอบ",
        siteName: "สถานีทดสอบ",
        companyName: "บริษัททดสอบ จำกัด",
        repName: "ผู้แทน",
        visitDate: "2026-12-20",
        certified: true,
        lines: [{ ...emptyConnectionLine("DARK_FIBER"), origin: "ก", destination: "ข", quantity: "2", distanceKm: "5", identifiers: "1-2" }],
      };
      const p = parseConnection(draft, "send");
      if (!p.ok) throw new Error("parse ต้องผ่าน");
      const saved = await saveConnectionTx(tx, null, p.data, NO_SIG, "u1");
      if (!("id" in saved)) throw new Error(saved.message);
      const f = (key: string) => ({ key, fileName: `${key}.pdf`, mimeType: "application/pdf", sizeBytes: 10 });
      const attached = await attachConnectionFilesTx(tx, saved.id, [f("k-test-1"), f("k-test-2")], null, "u1");
      const docs = await tx.document.findMany({ where: { connectionId: saved.id }, orderBy: { fileKey: "asc" } });
      const renamed = await updateConnectionFileTx(tx, saved.id, docs[0].id, "ฟอร์มที่บริษัทกรอก");
      const wrongOwner = await deleteConnectionFileTx(tx, "ไม่มีใบนี้", docs[0].id);
      const removed = await deleteConnectionFileTx(tx, saved.id, docs[1].id);
      const afterRemove = await tx.document.count({ where: { connectionId: saved.id } });
      const del = await deleteConnectionTx(tx, saved.id);
      const orphan = await tx.document.count({ where: { connectionId: saved.id } });
      // ใบที่ส่งแล้วแนบ/แก้/ลบไม่ได้
      const saved2 = await saveConnectionTx(tx, null, p.data, NO_SIG, "u1");
      if (!("id" in saved2)) throw new Error(saved2.message);
      await attachConnectionFilesTx(tx, saved2.id, [f("k-test-3")], null, "u1");
      const doc3 = await tx.document.findFirstOrThrow({ where: { connectionId: saved2.id } });
      await sendConnectionTx(tx, saved2.id, { companyName: "บริษัททดสอบ จำกัด", regionCode: "x", provinceName: "จังหวัดทดสอบ", lineCount: 1 }, new Date());
      const lockedAttach = await attachConnectionFilesTx(tx, saved2.id, [f("k-test-4")], null, "u1");
      const lockedEdit = await updateConnectionFileTx(tx, saved2.id, doc3.id, "x");
      const lockedDel = await deleteConnectionFileTx(tx, saved2.id, doc3.id);
      return { attached, docCount: docs.length, renamed, wrongOwner, removed, afterRemove, del, orphan, lockedAttach, lockedEdit, lockedDel };
    });
    expect(r.attached).toEqual({ ok: true, count: 2 });
    expect(r.docCount).toBe(2);
    expect(r.renamed).toEqual({ ok: true });
    expect(r.wrongOwner).toMatchObject({ message: expect.any(String) });
    expect(r.removed).toEqual({ ok: true, fileKey: "k-test-2" });
    expect(r.afterRemove).toBe(1);
    expect(r.del).toEqual({ keys: ["k-test-1"] });
    expect(r.orphan).toBe(0);
    for (const x of [r.lockedAttach, r.lockedEdit, r.lockedDel]) expect(x).toMatchObject({ message: expect.stringContaining("เฉพาะใบที่ยังเป็นร่าง") });
  });
});
