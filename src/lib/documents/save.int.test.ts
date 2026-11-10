/**
 * Integration test กับฐานข้อมูลจริง — rollback ทุกครั้ง ยกเว้นเคสไฟล์หาย (commit แล้วลบใน finally)
 */
import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { auditedTransaction } from "@/lib/audit";
import { db } from "@/lib/db";
import { GET } from "@/app/api/documents/[id]/route";
import { createDocumentTx, deleteDocumentTx, type DocumentInput } from "./save";

class Rollback extends Error {}
const kbt = { actor: "test-kbt", role: "KBT" as const, reason: "integration test" };

const reachable = await db.$queryRaw`SELECT 1`.then(() => true).catch(() => false);

const base = (contractId: string, revisionId: string | null, key: string): DocumentInput => ({
  key,
  fileName: "ทดสอบ.pdf",
  mimeType: "application/pdf",
  sizeBytes: 10,
  kind: "OTHER",
  annexNo: null,
  title: null,
  contractId,
  revisionId,
  uploadedBy: "test-kbt",
});

describe.skipIf(!reachable)("เอกสารสัญญา (DB)", () => {
  afterAll(() => db.$disconnect());

  it("สร้าง/ตรวจ/ลบ เอกสาร แล้ว rollback", async () => {
    const contract = await db.contract.findFirstOrThrow({ where: { revisions: { some: {} } }, select: { id: true, revisions: { select: { id: true }, take: 1 } } });
    const revisionId = contract.revisions[0].id;
    const other = await db.contract.findFirstOrThrow({ where: { id: { not: contract.id }, revisions: { some: {} } }, select: { revisions: { select: { id: true }, take: 1 } } });
    const otherRev = other.revisions[0].id;
    const before = await db.auditLog.count();
    const seen: Record<string, unknown> = {};

    await expect(
      auditedTransaction(kbt, async (tx) => {
        const { id } = await createDocumentTx(tx, base(contract.id, revisionId, "2026/11/test-int-a.pdf"));
        const row = await tx.document.findUniqueOrThrow({ where: { id } });
        seen.revisionId = row.revisionId;
        seen.audit = (await tx.auditLog.count()) - before;

        await expect(createDocumentTx(tx, { ...base(contract.id, null, "2026/11/test-int-b.pdf"), kind: "ANNEX" })).rejects.toThrow();
        await expect(createDocumentTx(tx, { ...base(contract.id, null, "2026/11/test-int-c.pdf"), kind: "ANNEX", annexNo: 9 })).rejects.toThrow();
        await expect(createDocumentTx(tx, base(contract.id, otherRev, "2026/11/test-int-d.pdf"))).rejects.toThrow();

        seen.deleted = await deleteDocumentTx(tx, id);
        seen.gone = await tx.document.findUnique({ where: { id } });
        seen.deleteMissing = await deleteDocumentTx(tx, id);
        throw new Rollback();
      }),
    ).rejects.toBeInstanceOf(Rollback);

    expect(seen.revisionId).toBe(revisionId);
    expect(seen.audit as number).toBeGreaterThanOrEqual(1);
    expect(seen.deleted).toEqual({ fileKey: "2026/11/test-int-a.pdf" });
    expect(seen.gone).toBeNull();
    expect(seen.deleteMissing).toBeNull();
    expect(await db.auditLog.count()).toBe(before);
    expect(await db.document.count({ where: { fileKey: { startsWith: "2026/11/test-int-" } } })).toBe(0);
  });

  it("เอกสารที่ไฟล์หายจากที่เก็บ → GET คืน 404", async () => {
    const contract = await db.contract.findFirstOrThrow({ select: { id: true } });
    let id: string | null = null;
    try {
      id = (await auditedTransaction(kbt, (tx) => createDocumentTx(tx, base(contract.id, null, "2026/11/test-int-missing.pdf")))).id;
      const res = await GET(new Request(`http://localhost/api/documents/${id}`), { params: Promise.resolve({ id }) });
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ message: "ไม่พบไฟล์" });
    } finally {
      if (id) {
        const docId = id;
        await auditedTransaction(kbt, (tx) => deleteDocumentTx(tx, docId));
      }
    }
  });
});
