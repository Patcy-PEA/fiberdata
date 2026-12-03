import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AvatarEditor } from "@/components/profile/avatar-editor";
import { PageHeader } from "@/components/shell/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser, ROLE_LABEL } from "@/lib/auth";
import { loadAvatarSrc } from "@/lib/profile/avatar-url";

export const metadata: Metadata = { title: "โปรไฟล์ · Fiber Data" };

async function Content() {
  await connection();
  const u = await getCurrentUser();
  const avatarSrc = await loadAvatarSrc(u.id);
  const rows: [string, string][] = [
    ["ชื่อ", u.displayName],
    ["หน่วยงาน", u.unitName],
    ["สิทธิ์", ROLE_LABEL[u.role]],
    ["บัญชี", u.id],
  ];
  return (
    <div className="flex max-w-3xl flex-col gap-4">
      <p role="note" className="rounded-control border border-brand-gold/40 bg-brand-gold/10 px-4 py-3 text-sm">
        ข้อมูลนี้มาจากทะเบียนผู้ใช้และสิทธิ์ของระบบ แก้ไขที่นี่ไม่ได้ (ระบบล็อกอินจริงยังไม่เปิดใช้ — ปัจจุบันเป็นผู้ใช้ตัวอย่าง) กบท. ปรับสิทธิ์ได้ที่เมนู “ผู้ใช้งาน”
      </p>
      <section aria-label="ข้อมูลผู้ใช้" className="flex flex-col items-start gap-6 rounded-card border border-border bg-card p-6 shadow-card sm:flex-row">
        <AvatarEditor avatarSrc={avatarSrc} initials={u.initials} />
        <dl className="grid min-w-0 flex-1 grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-muted">{k}</dt>
              <dd className="min-w-0 font-medium break-words">{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}

export default function ProfilePage() {
  return (
    <>
      <PageHeader title="โปรไฟล์" description="ข้อมูลบัญชีและสิทธิ์ของคุณ" />
      <Suspense fallback={<Skeleton className="h-48 w-full max-w-3xl rounded-card" />}>
        <Content />
      </Suspense>
    </>
  );
}
