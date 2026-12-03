"use client";

import { useActionState, useRef } from "react";
import type { FormState } from "@/app/(app)/customers/actions";
import { saveAvatar } from "@/app/(app)/profile/actions";
import { cn } from "@/lib/utils";

/** รูปโปรไฟล์ที่คลิกได้: คลิกวงกลมเพื่อเลือกไฟล์ → เลือกแล้วบันทึกทันที */
export function AvatarEditor({ avatarSrc, initials }: { avatarSrc: string | null; initials: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveAvatar, {});
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex w-20 shrink-0 flex-col items-center gap-2">
      <form ref={formRef} action={action}>
        <input
          ref={inputRef}
          type="file"
          name="file"
          accept="image/jpeg,image/png"
          className="sr-only"
          tabIndex={-1}
          onChange={() => formRef.current?.requestSubmit()}
        />
        <button
          type="button"
          aria-label="เปลี่ยนรูปโปรไฟล์"
          disabled={pending}
          onClick={() => inputRef.current?.click()}
          className="group relative flex size-20 items-center justify-center overflow-hidden rounded-full bg-primary pt-px text-2xl font-semibold text-primary-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-70"
        >
          {avatarSrc ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={avatarSrc} alt="" className="size-full object-cover" />
          ) : (
            <span aria-hidden="true">{initials}</span>
          )}
          <span
            aria-hidden="true"
            className={cn(
              "absolute inset-0 flex items-center justify-center bg-black/40 text-xs font-medium text-white transition-opacity",
              pending ? "opacity-100" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
            )}
          >
            {pending ? "กำลังบันทึก…" : "เปลี่ยนรูป"}
          </span>
        </button>
      </form>
      {(state.message ?? state.errors?.file) && <p role="alert" className="w-48 text-center text-xs text-danger">{state.message ?? state.errors?.file}</p>}
    </div>
  );
}
