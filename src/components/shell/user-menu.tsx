"use client";

import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

type Props = { initials: string; unitName: string; roleLabel: string; avatarSrc?: string | null };

/** วงกลมผู้ใช้ → โปรไฟล์ / ตั้งค่าการแจ้งเตือน / ออกจากระบบ (TODO(auth): ต่อเมื่อมีระบบล็อกอิน) */
export function UserMenu({ initials, unitName, roleLabel, avatarSrc }: Props) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`บัญชีผู้ใช้: ${unitName}`}
        className="flex size-11 items-center justify-center overflow-hidden rounded-full border-2 border-surface bg-primary pt-px text-sm leading-none font-semibold text-primary-foreground shadow-[0_0_0_1px_var(--input)] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        {avatarSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarSrc} alt="" className="size-full object-cover" />
        ) : (
          initials
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={6} className="w-[220px] rounded-xl p-1.5 shadow-menu ring-border">
        <div className="px-3 pt-2 pb-2.5">
          <p className="text-sm font-semibold">{unitName}</p>
          <p className="mt-0.5 text-xs text-ink-muted">สิทธิ์: {roleLabel}</p>
        </div>
        <DropdownMenuSeparator className="bg-divider" />
        <DropdownMenuItem render={<Link href="/profile" />} className="rounded-lg px-3 py-2.5 text-sm">
          โปรไฟล์
        </DropdownMenuItem>
        <DropdownMenuItem render={<Link href="/settings/notifications" />} className="rounded-lg px-3 py-2.5 text-sm">
          ตั้งค่าการแจ้งเตือน
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" className="rounded-lg px-3 py-2.5 text-sm">
          ออกจากระบบ
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
