import { deleteContractsTx } from "@/lib/contracts/delete";
import type { TX } from "@/lib/db";

export type DeleteSummary = {
  contracts: number;
  revisions: number;
  lineItems: number;
  coresReleased: number;
  ductBookings: number;
  documents: number;
  contacts: number;
};

/**
 * ลบคู่สัญญาพร้อมข้อมูลที่ผูกทั้งหมด (ใช้กับกรณีกรอกผิด) — ต้องเรียกใน auditedTransaction ด้วย tx เท่านั้น
 * ทุกแถวที่ลบ/แก้ถูกบันทึก AuditLog (ค่าเดิมทั้งแถว) โดย audit extension
 *
 * - core ที่มีเลขของรายการบริการ → ปล่อยกลับเป็น "ว่าง" (ช่วงสายไม่ถูกลบ)
 * - core "รอระบุ" (แถวไม่มีเลขที่สร้างตามสัญญา) → ลบ
 * - ท่อย่อยที่ไม่เหลือการจอง → กลับเป็น "ว่าง"
 * คืน null ถ้าไม่พบคู่สัญญา
 */
export async function deleteCustomerCascade(tx: TX, customerId: string): Promise<DeleteSummary | null> {
  const customer = await tx.customer.findUnique({ where: { id: customerId }, select: { id: true } });
  if (!customer) return null;

  const contractIds = (await tx.contract.findMany({ where: { customerId }, select: { id: true } })).map((x) => x.id);
  const deleted = await deleteContractsTx(tx, contractIds, customerId);
  const contacts = await tx.customerContact.deleteMany({ where: { customerId } });
  await tx.customer.delete({ where: { id: customerId } });

  return { ...deleted, contacts: contacts.count };
}

export type SharedContract = { contractNo: string; companyName: string };

/**
 * สัญญาของคู่สัญญารายอื่นที่มีคู่สัญญานี้อยู่ในกลุ่ม "ใช้ร่วม" (RevisionSharePartner)
 * ใช้แสดงคำเตือนก่อนลบ — เมื่อลบ ชื่อจะหายจากกลุ่มใช้ร่วมของสัญญาเหล่านั้น (ไม่บล็อกการลบ)
 * ไม่ซ้ำสัญญา เรียงตามเลขสัญญา; ไม่นับสัญญาของตัวเอง
 */
export async function findSharedContracts(client: Pick<TX, "revisionSharePartner">, customerId: string): Promise<SharedContract[]> {
  const rows = await client.revisionSharePartner.findMany({
    where: { customerId, revision: { contract: { customerId: { not: customerId } } } },
    select: { revision: { select: { contract: { select: { contractNo: true, customer: { select: { companyName: true } } } } } } },
  });
  const byNo = new Map<string, SharedContract>();
  for (const r of rows) {
    const k = r.revision.contract;
    byNo.set(k.contractNo, { contractNo: k.contractNo, companyName: k.customer.companyName });
  }
  return [...byNo.values()].sort((a, b) => a.contractNo.localeCompare(b.contractNo, "th", { numeric: true }));
}
