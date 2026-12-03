import { Suspense } from "react";
import { CurrentUserMenu } from "./current-user-menu";
import { MobileNav } from "./mobile-nav";
import { NotificationBellSkeleton } from "./notification-bell";
import { Notifications } from "./notifications";
import { Logo } from "./sidebar";
import { UserMenuSkeleton } from "./user-menu-skeleton";

/** แถบบนจอแคบ (< md): ☰ · โลโก้ · กระดิ่ง · ผู้ใช้ ในแถวเดียว — แทน sidebar และปุ่มขวาของ PageHeader */
export function MobileTopBar() {
  return (
    <div className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-sidebar px-3 py-2 md:hidden">
      <MobileNav />
      <Logo className="h-10 w-[150px]" />
      <div className="ml-auto flex items-center gap-2">
        <Suspense fallback={<NotificationBellSkeleton />}>
          <Notifications />
        </Suspense>
        <Suspense fallback={<UserMenuSkeleton />}>
          <CurrentUserMenu />
        </Suspense>
      </div>
    </div>
  );
}
