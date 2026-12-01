import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { navItem } from "@/components/shell/nav";
import { PageHeader } from "@/components/shell/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { UserDialog } from "@/components/users/user-dialog";
import { getCurrentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLES, UNITS } from "@/lib/users/validate";
import { cn } from "@/lib/utils";

const item = navItem("/users");

export const metadata: Metadata = { title: `${item.label} · Fiber Data` };

const label = <T extends string>(xs: { value: T; label: string }[], v: T) => xs.find((x) => x.value === v)?.label ?? v;

async function Content() {
  await connection();
  const [me, users] = await Promise.all([getCurrentUser(), db.appUser.findMany({ orderBy: [{ active: "desc" }, { displayName: "asc" }] })]);
  const canEdit = me.role === "KBT";

  return (
    <div className="flex flex-col gap-4">
      {canEdit && (
        <div className="flex justify-end">
          <UserDialog />
        </div>
      )}
      <p role="note" className="rounded-control border border-brand-gold/40 bg-brand-gold/10 px-4 py-3 text-sm">
        ทะเบียนนี้ใช้กำหนดสิทธิ์และหน่วยงานของผู้ใช้ — ระบบล็อกอินจริงยังไม่เปิดใช้ (ปัจจุบันใช้ผู้ใช้ตัวอย่าง) จึงยังไม่มีผลกับการเข้าใช้งาน
      </p>
      {users.length === 0 ? (
        <div className="rounded-card border border-border bg-card px-6 py-14 text-center shadow-card">
          <p className="mb-1 text-lg font-semibold">ยังไม่มีผู้ใช้งานในทะเบียน</p>
          {canEdit && <p className="text-sm text-ink-muted">เพิ่มผู้ใช้รายแรกด้วยปุ่ม “เพิ่มผู้ใช้”</p>}
        </div>
      ) : (
        <section aria-label="รายการผู้ใช้งาน" className="overflow-x-auto rounded-card border border-border bg-card shadow-card">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-brand-purple-soft text-ink-muted">
              <tr>
                {["ชื่อ-สกุล", "อีเมล", "สิทธิ์", "หน่วยงาน", "สถานะ", ""].map((h, i) => (
                  <th key={i} scope="col" className="px-5 py-3 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-divider">
                  <td className="px-5 py-3 font-medium">{u.displayName}</td>
                  <td className="px-5 py-3 text-ink-muted">{u.email}</td>
                  <td className="px-5 py-3">{label(ROLES, u.role)}</td>
                  <td className="px-5 py-3">{label(UNITS, u.unit)}</td>
                  <td className="px-5 py-3">
                    <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium", u.active ? "bg-success/10 text-success" : "bg-divider text-ink-muted")}>
                      {u.active ? "ใช้งาน" : "ปิดใช้งาน"}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right">
                    {canEdit && <UserDialog user={{ id: u.id, displayName: u.displayName, email: u.email, role: u.role, unit: u.unit, active: u.active }} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}

export default function UsersPage() {
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <Suspense fallback={<Skeleton className="h-64 w-full rounded-card" />}>
        <Content />
      </Suspense>
    </>
  );
}
