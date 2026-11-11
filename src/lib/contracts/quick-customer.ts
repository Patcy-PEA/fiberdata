import type { TX } from "@/lib/db";
import { parseCustomer, type FieldErrors } from "@/lib/customers/validate";

export type QuickCustomerInput = { companyName: string; taxId: string; customerGroup: string };
export type QuickCustomerResult = { customer: { id: string; companyName: string } } | { errors: FieldErrors };

/**
 * เพิ่มคู่สัญญาแบบย่อจากฟอร์มสัญญา (ชื่อ + เลขผู้เสียภาษี + กลุ่ม) — ที่อยู่/เขต/จังหวัดเติมทีหลังได้ที่หน้าคู่สัญญา
 * ต้องเรียกภายใน auditedTransaction
 */
export async function quickCreateCustomerTx(tx: TX, input: QuickCustomerInput): Promise<QuickCustomerResult> {
  const src = new Map<string, string>([
    ["companyName", input.companyName],
    ["taxId", input.taxId],
    ["customerGroup", input.customerGroup],
    ["address", ""],
    ["regionId", ""],
    ["provinceId", ""],
  ]);
  const parsed = parseCustomer(src);
  if (!parsed.ok) return { errors: parsed.errors };

  if (parsed.data.taxId) {
    const hit = await tx.customer.findFirst({ where: { taxId: parsed.data.taxId }, select: { id: true } });
    if (hit) return { errors: { taxId: "เลขประจำตัวผู้เสียภาษีนี้มีในระบบแล้ว" } };
  }
  const customer = await tx.customer.create({ data: parsed.data, select: { id: true, companyName: true } });
  return { customer };
}
