import type { TX } from "@/lib/db";
import { parseCustomer, type FieldErrors } from "@/lib/customers/validate";

export type QuickCustomerInput = { companyName: string; taxId: string; customerGroup: string; address?: string; regionId?: string; provinceId?: string };
export type QuickCustomerResult = { customer: { id: string; companyName: string; regionId: string | null } } | { errors: FieldErrors };

/**
 * เพิ่มคู่สัญญาจากฟอร์มสัญญา — ช่องและกฎตรวจเหมือนหน้าเพิ่มคู่สัญญา (ผู้ประสานงานเพิ่มทีหลังได้ที่หน้าคู่สัญญา)
 * ต้องเรียกภายใน auditedTransaction
 */
export async function quickCreateCustomerTx(tx: TX, input: QuickCustomerInput): Promise<QuickCustomerResult> {
  const src = new Map<string, string>([
    ["companyName", input.companyName],
    ["taxId", input.taxId],
    ["customerGroup", input.customerGroup],
    ["address", input.address ?? ""],
    ["regionId", input.regionId ?? ""],
    ["provinceId", input.provinceId ?? ""],
  ]);
  const parsed = parseCustomer(src);
  if (!parsed.ok) return { errors: parsed.errors };

  // เขต/จังหวัดที่เลือกต้องมีอยู่จริง (ข้อความเดียวกับหน้าคู่สัญญา)
  const errors: FieldErrors = {};
  if (parsed.data.regionId && !(await tx.region.findUnique({ where: { id: parsed.data.regionId }, select: { id: true } }))) errors.regionId = "เขตไม่ถูกต้อง";
  if (parsed.data.provinceId && !(await tx.province.findUnique({ where: { id: parsed.data.provinceId }, select: { id: true } }))) errors.provinceId = "จังหวัดไม่ถูกต้อง";
  if (Object.keys(errors).length) return { errors };

  if (parsed.data.taxId) {
    const hit = await tx.customer.findFirst({ where: { taxId: parsed.data.taxId }, select: { id: true } });
    if (hit) return { errors: { taxId: "เลขประจำตัวผู้เสียภาษีนี้มีในระบบแล้ว" } };
  }
  const customer = await tx.customer.create({ data: parsed.data, select: { id: true, companyName: true, regionId: true } });
  return { customer };
}
