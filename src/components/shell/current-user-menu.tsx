import { connection } from "next/server";
import { getCurrentUser, ROLE_LABEL } from "@/lib/auth";
import { UserMenu } from "./user-menu";

/** เมนูผู้ใช้ (อ่านข้อมูลผู้ใช้จึงต้องอยู่ใน Suspense) */
export async function CurrentUserMenu() {
  await connection();
  const user = await getCurrentUser();
  return <UserMenu initials={user.initials} unitName={user.unitName} roleLabel={ROLE_LABEL[user.role]} />;
}
