import { connection } from "next/server";
import { getCurrentUser, ROLE_LABEL } from "@/lib/auth";
import { loadAvatarSrc } from "@/lib/profile/avatar-url";
import { UserMenu } from "./user-menu";

/** เมนูผู้ใช้ + รูปโปรไฟล์ (อ่านฐานข้อมูล จึงต้องอยู่ใน Suspense) */
export async function CurrentUserMenu() {
  await connection();
  const user = await getCurrentUser();
  const avatarSrc = await loadAvatarSrc(user.id);
  return <UserMenu initials={user.initials} unitName={user.unitName} roleLabel={ROLE_LABEL[user.role]} avatarSrc={avatarSrc} />;
}
