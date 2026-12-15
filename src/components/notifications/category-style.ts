import { Bell, CalendarClock, ClipboardCheck, Clock, FileDown, FilePen, FileText, PencilLine, TriangleAlert, type LucideIcon } from "lucide-react";
import type { NotifCategory } from "@/lib/notifications/categories";

/** ไอคอน + สีวงกลมของแต่ละหมวด (ใช้เฉพาะสีใน token) — ใช้ได้ทั้ง server และ client component */
export const CATEGORY_STYLE: Record<NotifCategory, { icon: LucideIcon; tone: string }> = {
  TO_QUOTE: { icon: FileText, tone: "bg-brand-gold/15 text-primary" },
  TO_LINK: { icon: FilePen, tone: "bg-brand-gold/15 text-primary" },
  TO_CONFIRM: { icon: ClipboardCheck, tone: "bg-brand-gold/15 text-primary" },
  RESERVATION: { icon: CalendarClock, tone: "bg-brand-purple-tint text-brand-purple" },
  CHANGE: { icon: PencilLine, tone: "bg-primary/10 text-primary" },
  FAULT: { icon: TriangleAlert, tone: "bg-danger/10 text-danger" },
  CONTRACT: { icon: FileText, tone: "bg-primary/10 text-primary" },
  DOCUMENT: { icon: FileDown, tone: "bg-primary/10 text-primary" },
  DUE: { icon: Clock, tone: "bg-brand-gold/15 text-primary" },
  OTHER: { icon: Bell, tone: "bg-divider text-ink-muted" },
};
