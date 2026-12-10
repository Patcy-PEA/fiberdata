import { Suspense, type ReactNode } from "react";
import { CurrentUserMenu } from "./current-user-menu";
import { NotificationBellSkeleton } from "./notification-bell";
import { Notifications } from "./notifications";
import { UserMenuSkeleton } from "./user-menu-skeleton";

/**
 * Header ของทุกหน้า (DESIGN.md: Layout)
 * หัวข้อ 38px/700 สี primary + คำอธิบาย 16px ซ้าย; กระดิ่ง 44px + วงกลมผู้ใช้ 44px ขวา
 */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-center gap-3 px-1.5 py-3">
      <div className="min-w-0 flex-1 basis-64">
        <h1 className="mb-1.5 text-[32px] leading-[1.15] font-bold tracking-[-0.01em] text-primary sm:text-[38px]">{title}</h1>
        {description && <p className="text-base text-ink-muted">{description}</p>}
      </div>
      {actions}
      {/* จอแคบ: กระดิ่ง/ผู้ใช้ย้ายไปอยู่ที่ MobileTopBar */}
      <div className="hidden items-center gap-3 md:flex">
        <Suspense fallback={<NotificationBellSkeleton />}>
          <Notifications />
        </Suspense>
        <Suspense fallback={<UserMenuSkeleton />}>
          <CurrentUserMenu />
        </Suspense>
      </div>
    </header>
  );
}
