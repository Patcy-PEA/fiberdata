"use client";

import { CheckCheck } from "lucide-react";
import { useTransition } from "react";
import { markAllNotificationsRead } from "@/app/actions/notifications";
import { Button } from "@/components/ui/button";
import type { NotifCategory } from "@/lib/notifications/categories";

/** ทำเครื่องหมายว่าอ่านแล้วทั้งหมวด (หรือทั้งหมดเมื่อไม่ระบุหมวด) */
export function MarkReadButton({ category, count, label }: { category?: NotifCategory; count: number; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Button type="button" variant="outline" size="lg" disabled={count === 0 || pending} onClick={() => start(async () => void (await markAllNotificationsRead(category)))}>
      <CheckCheck aria-hidden="true" /> {label}
    </Button>
  );
}
