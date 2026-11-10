import type { AuditActor } from "@/lib/audit";
import { getCurrentUser } from "@/lib/auth";

export const NO_PERMISSION_MESSAGE = "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การอัปโหลด/ลบเอกสารทำได้เฉพาะ กบท.";

/** เฉพาะ กบท. — คืน null ถ้าไม่มีสิทธิ์ */
export async function requireKbt(reason?: string): Promise<AuditActor | null> {
  const user = await getCurrentUser();
  if (user.role !== "KBT") return null;
  return { actor: user.id, role: user.role, unit: user.unit, ...(reason ? { reason } : {}) };
}
