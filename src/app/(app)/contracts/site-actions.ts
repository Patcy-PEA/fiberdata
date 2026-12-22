"use server";

import { auditedTransaction } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";
import { createSiteTx } from "@/lib/sites/save";
import { parseSite, type FieldErrors } from "@/lib/sites/validate";

export type QuickSiteResult = { errors: FieldErrors } | { site: { name: string } };

/** เพิ่มสถานที่จากฟอร์มสัญญา (เฉพาะ กบท.) — ช่องเดียวกับหน้าสถานที่; ไม่ redirect/refresh เพื่อไม่ให้ข้อมูลที่กรอกค้างอยู่หาย */
export async function quickCreateSite(input: Record<string, string>): Promise<QuickSiteResult> {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return { errors: { name: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว" } };
  const fields: Record<string, string> = {};
  for (const k of ["name", "province", "district", "regionId", "map"]) fields[k] = typeof input?.[k] === "string" ? input[k] : "";
  const parsed = parseSite({ get: (k: string) => fields[k] });
  if (!parsed.ok) return { errors: parsed.errors };
  const r = await auditedTransaction({ actor: user.id, role: user.role, unit: user.unit, reason: "เพิ่มสถานที่จากฟอร์มสัญญา" }, (tx) => createSiteTx(tx, parsed.data));
  if (!("ok" in r)) return { errors: "errors" in r ? r.errors : { name: r.message } };
  return { site: { name: parsed.data.name } };
}
