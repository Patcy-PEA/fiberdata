import type { OrgUnit } from "@/generated/prisma/enums";
import { categoryOf, type NotifCategory } from "./categories";
import type { NotificationDraft } from "./rules";

/** ตัดแจ้งเตือนที่หน่วยงานผู้รับปิดรับหมวดนั้นไว้ (pure) — muted = Set ของ "<unit>:<category>" */
export const muteKey = (unit: OrgUnit, category: NotifCategory | string) => `${unit}:${category}`;

export function dropMuted<T extends Pick<NotificationDraft, "recipientUnit" | "type" | "payload">>(drafts: T[], muted: Set<string>): T[] {
  if (muted.size === 0) return drafts;
  return drafts.filter((d) => !muted.has(muteKey(d.recipientUnit, categoryOf(d.type, d.recipientUnit, d.payload))));
}
