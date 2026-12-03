"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/(app)/customers/actions";
import { saveNotificationSettings } from "@/app/(app)/settings/notifications/actions";
import { CATEGORY_STYLE } from "@/components/notifications/category-style";
import { FormMessage } from "@/components/customers/form-bits";
import { Button } from "@/components/ui/button";
import { CATEGORY_LABEL, type NotifCategory } from "@/lib/notifications/categories";
import { cn } from "@/lib/utils";

export type CategoryOption = { category: NotifCategory; description: string; enabled: boolean };

export function NotificationSettingsForm({ options }: { options: CategoryOption[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveNotificationSettings, {});
  return (
    <form action={action} className="flex flex-col gap-4">
      <FormMessage message={state.message} />
      <ul className="overflow-hidden rounded-card border border-border bg-card shadow-card">
        {options.map(({ category, description, enabled }) => {
          const { icon: Icon, tone } = CATEGORY_STYLE[category];
          return (
            <li key={category} className="border-t border-divider first:border-t-0">
              <label className="flex min-h-14 cursor-pointer items-center gap-4 px-5 py-3 hover:bg-brand-purple-soft">
                <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", tone)}>
                  <Icon aria-hidden="true" className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{CATEGORY_LABEL[category]}</span>
                  <span className="block text-sm text-ink-muted">{description}</span>
                </span>
                <input type="checkbox" name="category" aria-label={CATEGORY_LABEL[category]} value={category} defaultChecked={enabled} className="size-5 shrink-0 accent-primary" />
              </label>
            </li>
          );
        })}
      </ul>
      <div className="flex items-center gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </Button>
        {state.ok && !pending && (
          <p role="status" className="text-sm text-success">
            บันทึกแล้ว
          </p>
        )}
      </div>
    </form>
  );
}
