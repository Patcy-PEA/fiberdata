"use server";

import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { quickCreateCustomerTx, type QuickCustomerInput, type QuickCustomerResult } from "@/lib/contracts/quick-customer";

/** เพิ่มคู่สัญญาจากฟอร์มสัญญา (เฉพาะ กบท.) — ไม่ redirect/refresh เพื่อไม่ให้ข้อมูลที่กรอกค้างอยู่หาย */
export async function quickCreateCustomer(input: QuickCustomerInput): Promise<QuickCustomerResult> {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return { errors: { companyName: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว" } };
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  return auditedTransaction({ actor: user.id, role: user.role, unit: user.unit, reason: "เพิ่มคู่สัญญาจากฟอร์มสัญญา" }, (tx) =>
    quickCreateCustomerTx(tx, { companyName: str(input?.companyName), taxId: str(input?.taxId), customerGroup: str(input?.customerGroup) }),
  );
}
