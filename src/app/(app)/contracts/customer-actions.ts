"use server";

import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { quickCreateCustomerTx, type QuickCustomerInput, type QuickCustomerResult } from "@/lib/contracts/quick-customer";

/** เพิ่มบริษัทจากฟอร์มสัญญา (เฉพาะ กบท.) — ไม่ redirect/refresh เพื่อไม่ให้ข้อมูลที่กรอกค้างอยู่หาย */
export async function quickCreateCustomer(input: QuickCustomerInput): Promise<QuickCustomerResult> {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return { errors: { companyName: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว" } };
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  try {
    return await auditedTransaction({ actor: user.id, role: user.role, unit: user.unit, reason: "เพิ่มบริษัทจากฟอร์มสัญญา" }, (tx) =>
      quickCreateCustomerTx(tx, { companyName: str(input?.companyName), taxId: str(input?.taxId), customerGroup: str(input?.customerGroup), address: str(input?.address), regionIds: strs(input?.regionIds), provinceIds: strs(input?.provinceIds) }),
    );
  } catch (e) {
    // เลขภาษีซ้ำจากการบันทึกพร้อมกัน (unique) — transaction ถูกยกเลิกทั้งก้อน ไม่มีอะไรค้างครึ่งทาง
    if (typeof e === "object" && e !== null && (e as { code?: string }).code === "P2002") return { errors: { taxId: "เลขประจำตัวผู้เสียภาษีนี้มีในระบบแล้ว" } };
    throw e;
  }
}
