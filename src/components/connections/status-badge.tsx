import { cn } from "@/lib/utils";

export const STATUS_LABEL = { DRAFT: "ร่าง", SENT: "ส่งให้ กบท. แล้ว", QUOTED: "จัดทำใบเสนอแล้ว" } as const;
const TONE = {
  DRAFT: "bg-ink/5 text-ink-muted",
  SENT: "bg-pastel-green text-pastel-green-ink",
  QUOTED: "bg-brand-purple-tint text-brand-purple",
} as const;

export function StatusBadge({ status }: { status: keyof typeof STATUS_LABEL }) {
  return <span className={cn("inline-flex h-7 items-center rounded-full px-3 text-sm font-medium", TONE[status])}>{STATUS_LABEL[status]}</span>;
}
