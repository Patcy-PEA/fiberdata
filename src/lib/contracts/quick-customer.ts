import type { TX } from "@/lib/db";
import { parseCustomer, type FieldErrors } from "@/lib/customers/validate";

export type QuickCustomerInput = { companyName: string; taxId: string; customerGroup: string; address?: string; regionIds?: string[]; provinceIds?: string[] };
export type QuickCustomerResult = { customer: { id: string; companyName: string; regionIds: string[] } } | { errors: FieldErrors };

/**
 * เพิ่มบริษัทจากฟอร์มสัญญา — ช่องและกฎตรวจเหมือนหน้าเพิ่มบริษัท (ผู้ประสานงานเพิ่มทีหลังได้ที่หน้าบริษัท)
 * ต้องเรียกภายใน auditedTransaction
 */
export async function quickCreateCustomerTx(tx: TX, input: QuickCustomerInput): Promise<QuickCustomerResult> {
  const fd = new FormData();
  fd.set("companyName", input.companyName);
  fd.set("taxId", input.taxId);
  fd.set("customerGroup", input.customerGroup);
  fd.set("address", input.address ?? "");
  for (const id of input.regionIds ?? []) fd.append("regionIds", id);
  for (const id of input.provinceIds ?? []) fd.append("provinceIds", id);
  const src = fd;
  const parsed = parseCustomer(src);
  if (!parsed.ok) return { errors: parsed.errors };

  // เขต/จังหวัดที่เลือกต้องมีอยู่จริง (ข้อความเดียวกับหน้าบริษัท)
  const errors: FieldErrors = {};
  const { regionIds, provinceIds, ...rest } = parsed.data;
  if (regionIds.length && (await tx.region.count({ where: { id: { in: regionIds } } })) !== regionIds.length) errors.regionIds = "เขตไม่ถูกต้อง";
  if (provinceIds.length && (await tx.province.count({ where: { id: { in: provinceIds } } })) !== provinceIds.length) errors.provinceIds = "จังหวัดไม่ถูกต้อง";
  if (Object.keys(errors).length) return { errors };

  if (parsed.data.taxId) {
    const hit = await tx.customer.findFirst({ where: { taxId: parsed.data.taxId }, select: { id: true } });
    if (hit) return { errors: { taxId: "เลขประจำตัวผู้เสียภาษีนี้มีในระบบแล้ว" } };
  }
  const created = await tx.customer.create({
    data: { ...rest, regions: { connect: regionIds.map((id) => ({ id })) }, provinces: { connect: provinceIds.map((id) => ({ id })) } },
    select: { id: true, companyName: true, regions: { select: { id: true } } },
  });
  return { customer: { id: created.id, companyName: created.companyName, regionIds: created.regions.map((r) => r.id) } };
}
