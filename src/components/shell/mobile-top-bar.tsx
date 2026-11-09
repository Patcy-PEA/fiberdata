import { Suspense } from "react";
import { getCurrentUser, ROLE_LABEL } from "@/lib/auth";
import { MobileNav } from "./mobile-nav";
import { NotificationBellSkeleton } from "./notification-bell";
import { Notifications } from "./notifications";
import { Logo } from "./sidebar";
import { UserMenu } from "./user-menu";

/** แถบบนจอแคบ (< md): ☰ · โลโก้ · กระดิ่ง · ผู้ใช้ ในแถวเดียว — แทน sidebar และปุ่มขวาของ PageHeader */
export async function MobileTopBar() {
  const user = await getCurrentUser();
  return (
    <div className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-sidebar px-3 py-2 md:hidden">
      <MobileNav />
      <Logo className="h-10 w-[150px]" />
      <div className="ml-auto flex items-center gap-2">
        <Suspense fallback={<NotificationBellSkeleton />}>
          <Notifications />
        </Suspense>
        <UserMenu initials={user.initials} unitName={user.unitName} roleLabel={ROLE_LABEL[user.role]} />
      </div>
    </div>
  );
}
