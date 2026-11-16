"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ExternalLink, X } from "lucide-react";
import { FilePreview } from "@/components/contracts/file-preview";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PreviewFile = { id: string; title: string | null; fileName: string; mimeType: string | null; meta?: string };

/** ตัวอย่างไฟล์แบบ modal กลางจอ — พื้นหลังหน้าเดิมเบลอ ปิดด้วยปุ่ม ×, Esc หรือคลิกนอกกรอบ */
export function FilePreviewModal({ file, url, onClose }: { file: PreviewFile | null; url: (id: string) => string; onClose: () => void }) {
  return (
    <Dialog.Root open={file !== null} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-ink/30 backdrop-blur-sm transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-32px)] w-[min(1040px,calc(100vw-32px))] -translate-x-1/2 -translate-y-1/2 flex-col rounded-card bg-card text-base shadow-[0_24px_64px_rgba(20,16,40,0.24)] outline-none transition duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          {file && (
            <>
              <div className="flex items-start gap-3 border-b border-divider px-5 py-4 sm:px-6">
                <div className="min-w-0 flex-1">
                  <Dialog.Title className="text-lg font-semibold break-words text-primary">{file.title ?? file.fileName}</Dialog.Title>
                  <Dialog.Description className="truncate text-sm text-ink-muted">{[file.title ? file.fileName : null, file.meta].filter(Boolean).join(" · ")}</Dialog.Description>
                </div>
                <a href={url(file.id)} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline" }), "hidden shrink-0 sm:inline-flex")}>
                  <ExternalLink aria-hidden="true" /> เปิดในแท็บใหม่
                </a>
                <Dialog.Close
                  aria-label="ปิดตัวอย่างไฟล์"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-control text-ink-muted outline-none hover:bg-brand-purple-soft hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-5" aria-hidden="true" />
                </Dialog.Close>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 sm:px-6">
                <FilePreview url={url(file.id)} fileName={file.fileName} mimeType={file.mimeType} frameClass="h-[min(72vh,820px)]" />
              </div>
            </>
          )}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
