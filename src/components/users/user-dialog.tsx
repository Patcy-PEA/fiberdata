"use client";

import { Dialog } from "@base-ui/react/dialog";
import { Pencil, Plus } from "lucide-react";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/(app)/customers/actions";
import { saveUser } from "@/app/(app)/users/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { buttonVariants } from "@/components/ui/button";
import { ROLES, UNITS, type UserInput } from "@/lib/users/validate";
import { cn } from "@/lib/utils";

export type UserRow = UserInput & { id: string };

/** ปุ่ม + dialog เพิ่ม/แก้ไขผู้ใช้ (เฉพาะ กบท.) */
export function UserDialog({ user }: { user?: UserRow }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(async (p: FormState, fd: FormData) => {
    const r = await saveUser(user?.id ?? null, p, fd);
    if (r.ok) setOpen(false);
    return r;
  }, {});
  const e = state.errors ?? {};
  const v = state.values;
  const val = (k: keyof UserInput, init: string) => v?.[k] ?? init;
  const checked = v ? v.active === "on" : (user?.active ?? true);

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger className={user ? buttonVariants({ variant: "outline", size: "sm" }) : buttonVariants({ size: "lg" })}>
        {user ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />} {user ? "แก้ไข" : "เพิ่มผู้ใช้"}
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-black/30 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(460px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 rounded-card bg-card p-6 shadow-menu">
          <Dialog.Title className="mb-4 text-lg font-semibold">{user ? "แก้ไขผู้ใช้งาน" : "เพิ่มผู้ใช้งาน"}</Dialog.Title>
          <form action={formAction} key={v ? JSON.stringify(v) : "init"} className="flex flex-col gap-4">
            <FormMessage message={state.message} />
            <Field id="displayName" label="ชื่อ-สกุล" required error={e.displayName}>
              <input {...fieldProps("displayName", e.displayName)} defaultValue={val("displayName", user?.displayName ?? "")} className={cn(inputCls, "h-11")} />
            </Field>
            <Field id="email" label="อีเมล" required error={e.email}>
              <input {...fieldProps("email", e.email)} type="email" defaultValue={val("email", user?.email ?? "")} className={cn(inputCls, "h-11")} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field id="role" label="สิทธิ์" required error={e.role}>
                <select {...fieldProps("role", e.role)} defaultValue={val("role", user?.role ?? "")} className={cn(inputCls, "h-11")}>
                  <option value="">เลือก…</option>
                  {ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="unit" label="หน่วยงาน" required error={e.unit}>
                <select {...fieldProps("unit", e.unit)} defaultValue={val("unit", user?.unit ?? "")} className={cn(inputCls, "h-11")}>
                  <option value="">เลือก…</option>
                  {UNITS.map((u) => (
                    <option key={u.value} value={u.value}>
                      {u.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="active" defaultChecked={checked} className="size-4 accent-primary" /> เปิดใช้งาน
            </label>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <Dialog.Close className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</Dialog.Close>
              <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
                {pending ? "กำลังบันทึก…" : "บันทึก"}
              </button>
            </div>
          </form>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
