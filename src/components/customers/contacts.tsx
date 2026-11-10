"use client";

import { Mail, Pencil, Phone, Plus, Trash2, X } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import {
  deleteContact,
  saveContact,
  type FormState,
} from "@/app/(app)/customers/actions";
import { buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetTitle,
} from "@/components/ui/sheet";
import type { ContactRole } from "@/generated/prisma/enums";
import { CONTACT_ROLE_LABEL, CONTACT_ROLES } from "@/lib/customers/labels";
import { cn } from "@/lib/utils";
import { ConfirmDelete } from "./confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "./form-bits";

export type Contact = {
  id: string;
  name: string;
  role: ContactRole;
  phone: string | null;
  email: string | null;
};

const SIGNING: ContactRole[] = ["SIGNATORY", "WITNESS"];

/** สีประจำบทบาท — ใช้สีเขตใน token (ตัวอักษรเข้มบนพื้นจาง อ่านง่าย ≥ 4.5:1); เขียนเต็มเพื่อให้ Tailwind สแกนเจอ */
const ROLE_TONE: Record<ContactRole, string> = {
  COORDINATOR: "bg-region-3/8 text-region-3",
  OPERATIONS: "bg-region-2/8 text-region-2",
  FINANCE: "bg-region-9/8 text-region-9",
  CONTRACT: "bg-region-6/8 text-region-6",
  SIGNATORY: "bg-divider text-ink-muted",
  WITNESS: "bg-divider text-ink-muted",
};

const iconBtn =
  "flex size-10 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-brand-purple-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-ring";

/** ผู้ประสานงานหลายคน รายการเดียว — ผู้ลงนาม/พยานเรียงไว้ท้าย (REQUIREMENTS §3) */
export function Contacts({
  customerId,
  customerName,
  contacts,
  canEdit,
}: {
  customerId: string;
  customerName: string;
  contacts: Contact[];
  canEdit: boolean;
}) {
  const [editing, setEditing] = useState<Contact | "new" | null>(null);

  return (
    <section
      aria-labelledby="contacts-title"
      className="rounded-card border border-border bg-card shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-5 py-4">
        <div>
          <h2 id="contacts-title" className="text-[17px] font-semibold">
            ผู้ประสานงาน
          </h2>
          <p className="text-[13px] text-ink-muted">
            {contacts.length ? `${contacts.length} คน` : "ยังไม่มีข้อมูล"}
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() => setEditing("new")}
            className={buttonVariants({ variant: "outline" })}
          >
            <Plus aria-hidden="true" /> เพิ่มผู้ประสานงาน
          </button>
        )}
      </div>

      {contacts.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-ink-muted">
          ยังไม่ได้บันทึกผู้ประสานงาน
          {canEdit && " — กด “เพิ่มผู้ประสานงาน”"}
        </p>
      ) : (
        <ul className="px-2 py-3">
          {contacts.map((c) => (
            <li
              key={c.id}
              className="flex items-start gap-3 rounded-xl px-3 py-2.5 hover:bg-brand-purple-soft/60"
            >
              <div
                className={cn("flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold", ROLE_TONE[c.role])}
                aria-hidden="true"
              >
                {c.name
                  .replace(/^(นาย|นางสาว|นาง|น\.ส\.|คุณ)\s*/, "")
                  .slice(0, 1)}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium break-words">{c.name}</p>
                <p className="mt-0.5">
                  <span className={cn("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-medium", ROLE_TONE[c.role])}>
                    {CONTACT_ROLE_LABEL[c.role]}
                  </span>
                </p>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-muted">
                  {c.phone && (
                    <a
                      href={`tel:${c.phone.replace(/[^0-9+]/g, "")}`}
                      className="inline-flex items-center gap-1.5 hover:text-primary hover:underline"
                    >
                      <Phone className="size-3.5" aria-hidden="true" />
                      {c.phone}
                    </a>
                  )}
                  {c.email && (
                    <a
                      href={`mailto:${c.email}`}
                      className="inline-flex min-w-0 items-center gap-1.5 break-all hover:text-primary hover:underline"
                    >
                      <Mail className="size-3.5 shrink-0" aria-hidden="true" />
                      {c.email}
                    </a>
                  )}
                  {!c.phone && !c.email && (
                    <span className="text-ink-subtle">ไม่มีเบอร์โทร/อีเมล</span>
                  )}
                </div>
              </div>
              {canEdit && (
                <div className="flex shrink-0">
                  <button
                    type="button"
                    aria-label={`แก้ไข ${c.name}`}
                    onClick={() => setEditing(c)}
                    className={iconBtn}
                  >
                    <Pencil className="size-4" aria-hidden="true" />
                  </button>
                  <ConfirmDelete
                    action={deleteContact.bind(null, customerId, c.id)}
                    title="ลบผู้ประสานงาน?"
                    description={`ลบ ${c.name} (${CONTACT_ROLE_LABEL[c.role]}) ออกจาก ${customerName} — ประวัติการลบจะถูกบันทึกไว้`}
                    triggerLabel={`ลบ ${c.name}`}
                    triggerClassName={cn(
                      iconBtn,
                      "hover:bg-danger/5 hover:text-danger",
                    )}
                    trigger={<Trash2 className="size-4" aria-hidden="true" />}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {canEdit && (
        <Sheet
          open={editing !== null}
          onOpenChange={(o) => !o && setEditing(null)}
        >
          <SheetContent
            side="right"
            showCloseButton={false}
            className="w-full gap-0 border-l-0 p-0 shadow-[-12px_0_40px_rgba(20,16,40,0.16)] data-[side=right]:w-full data-[side=right]:sm:max-w-[440px]"
          >
            {editing !== null && (
              <ContactForm
                key={editing === "new" ? "new" : editing.id}
                customerId={customerId}
                customerName={customerName}
                contact={editing === "new" ? null : editing}
                onDone={() => setEditing(null)}
              />
            )}
          </SheetContent>
        </Sheet>
      )}
    </section>
  );
}

function ContactForm({
  customerId,
  customerName,
  contact,
  onDone,
}: {
  customerId: string;
  customerName: string;
  contact: Contact | null;
  onDone: () => void;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    saveContact.bind(null, customerId, contact?.id ?? null),
    {},
  );
  const e = state.errors ?? {};
  const v = state.values;

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form
      key={v ? JSON.stringify(v) : "init"}
      action={formAction}
      noValidate
      className="flex h-full flex-col"
    >
      <div className="flex items-start gap-3 border-b border-divider px-6 pt-6 pb-[18px]">
        <div className="min-w-0 flex-1">
          <p className="mb-1 text-[13px] font-medium text-primary">
            {customerName}
          </p>
          <SheetTitle className="text-[21px] leading-tight font-semibold">
            {contact ? "แก้ไขผู้ประสานงาน" : "เพิ่มผู้ประสานงาน"}
          </SheetTitle>
        </div>
        <SheetClose
          aria-label="ปิด"
          className="flex size-11 shrink-0 items-center justify-center rounded-control border border-input bg-surface outline-none hover:border-brand-purple/40 focus-visible:ring-2 focus-visible:ring-ring"
        >
          <X className="size-[18px]" aria-hidden="true" />
        </SheetClose>
      </div>

      <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
        <FormMessage message={state.message} />
        <Field id="name" label="ชื่อ-นามสกุล" required error={e.name}>
          <input
            {...fieldProps("name", e.name)}
            defaultValue={v?.name ?? contact?.name ?? ""}
            required
            maxLength={200}
            autoComplete="name"
            className={cn(inputCls, "h-11")}
          />
        </Field>

        <fieldset
          className="flex flex-col gap-2"
          aria-describedby={e.role ? "role-error" : undefined}
        >
          <legend className="mb-1.5 text-sm font-medium">
            บทบาท
            <span className="text-danger" aria-hidden="true">
              {" "}
              *
            </span>
          </legend>
          <div className="grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
            {/* ผู้ลงนาม/พยานไม่แสดงและไม่ให้เลือกในหน้าลูกค้า */}
            {CONTACT_ROLES.filter((r) => !SIGNING.includes(r.value)).map((r) => (
              <label
                key={r.value}
                className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-input bg-surface px-3.5 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring"
              >
                <input
                  type="radio"
                  name="role"
                  value={r.value}
                  defaultChecked={
                    (v?.role ?? contact?.role ?? "COORDINATOR") === r.value
                  }
                  className="accent-primary"
                />
                {r.label}
              </label>
            ))}
          </div>
          {e.role && (
            <p id="role-error" className="text-[13px] text-danger">
              {e.role}
            </p>
          )}
        </fieldset>

        <Field id="phone" label="เบอร์โทร" error={e.phone}>
          <input
            {...fieldProps("phone", e.phone)}
            defaultValue={v?.phone ?? contact?.phone ?? ""}
            type="tel"
            maxLength={60}
            autoComplete="tel"
            placeholder="เช่น 02-000-0000 ต่อ 12"
            className={cn(inputCls, "h-11")}
          />
        </Field>
        <Field id="email" label="อีเมล" error={e.email}>
          <input
            {...fieldProps("email", e.email)}
            defaultValue={v?.email ?? contact?.email ?? ""}
            type="email"
            maxLength={200}
            autoComplete="email"
            placeholder="name@example.com"
            className={cn(inputCls, "h-11")}
          />
        </Field>
      </div>

      <div className="flex justify-end gap-2 border-t border-divider px-6 py-4">
        <SheetClose
          className={buttonVariants({ variant: "outline", size: "lg" })}
        >
          ยกเลิก
        </SheetClose>
        <button
          type="submit"
          disabled={pending}
          className={buttonVariants({ size: "lg" })}
        >
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}
