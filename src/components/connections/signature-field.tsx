"use client";

import { ImageUp, PenLine, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { MAX_SIGNATURE_BYTES, type SignatureInput } from "@/lib/connections/validate";
import { cn } from "@/lib/utils";

const W = 480;
const H = 160;

/** วาดลายเซ็นบนแผ่นเซ็น (เมาส์/นิ้ว/ปากกา) — คืน PNG พื้นโปร่งใส */
function Pad({ onDone, onCancel }: { onDone: (dataUrl: string) => void; onCancel: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const last = useRef<{ x: number; y: number } | null>(null);
  const [empty, setEmpty] = useState(true);
  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  };
  const draw = (e: React.PointerEvent) => {
    if (!last.current) return;
    const ctx = ref.current!.getContext("2d")!;
    const p = pos(e);
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.strokeStyle = "#1a1a2e";
    ctx.beginPath();
    ctx.moveTo(last.current.x, last.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
    setEmpty(false);
  };
  const clear = () => {
    ref.current!.getContext("2d")!.clearRect(0, 0, W, H);
    setEmpty(true);
  };
  return (
    <div className="flex flex-col gap-2">
      <canvas
        ref={ref}
        width={W}
        height={H}
        aria-label="แผ่นเซ็นชื่อ — ลากเมาส์หรือนิ้วเพื่อเซ็น"
        className="aspect-[3/1] w-full touch-none rounded-control border border-dashed border-brand-purple/40 bg-surface"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          last.current = pos(e);
        }}
        onPointerMove={draw}
        onPointerUp={() => (last.current = null)}
        onPointerCancel={() => (last.current = null)}
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={empty} onClick={() => onDone(ref.current!.toDataURL("image/png"))} className={buttonVariants({ size: "sm" })}>
          ใช้ลายเซ็นนี้
        </button>
        <button type="button" onClick={clear} className={buttonVariants({ variant: "outline", size: "sm" })}>
          ล้างแผ่นเซ็น
        </button>
        <button type="button" onClick={onCancel} className={buttonVariants({ variant: "ghost", size: "sm" })}>
          ยกเลิก
        </button>
      </div>
    </div>
  );
}

/**
 * ช่องลายเซ็น: วาดบนจอ หรืออัปโหลดรูป (PNG/JPG ≤ 700 KB) — เป็นภาพแนบในเอกสาร ไม่ใช่ลายเซ็นอิเล็กทรอนิกส์ตามกฎหมาย
 * ไม่ใส่ = เว้นช่องไว้เซ็นมือหลังพิมพ์
 */
export function SignatureField({
  label,
  savedUrl,
  value,
  onChange,
  disabled,
  error,
}: {
  label: string;
  /** ลายเซ็นที่บันทึกไว้แล้ว (data URL) */
  savedUrl: string | null;
  value: SignatureInput;
  onChange: (v: SignatureInput) => void;
  disabled?: boolean;
  error?: string;
}) {
  const [drawing, setDrawing] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const shown = value.dataUrl ?? (value.clear ? null : savedUrl);

  const upload = (f: File | undefined) => {
    setUploadError("");
    if (!f) return;
    if (!/^image\/(png|jpeg)$/.test(f.type)) return setUploadError("ใช้ไฟล์ PNG หรือ JPG เท่านั้น");
    if (f.size > MAX_SIGNATURE_BYTES) return setUploadError("รูปใหญ่เกิน 700 KB — ย่อรูปก่อนอัปโหลด");
    const r = new FileReader();
    r.onload = () => onChange({ dataUrl: String(r.result), clear: false });
    r.readAsDataURL(f);
  };

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-medium">{label}</span>
      {drawing ? (
        <Pad
          onDone={(d) => {
            onChange({ dataUrl: d, clear: false });
            setDrawing(false);
          }}
          onCancel={() => setDrawing(false)}
        />
      ) : (
        <div className={cn("flex aspect-[3/1] w-full items-center justify-center overflow-hidden rounded-control border bg-surface", shown ? "border-input" : "border-dashed border-input")}>
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL ของลายเซ็น */}
          {shown ? <img src={shown} alt={`ลายเซ็น ${label}`} className="max-h-full max-w-full object-contain" /> : <span className="px-4 text-center text-sm text-ink-subtle">{disabled ? "ไม่มีลายเซ็น — เซ็นมือบนกระดาษ" : "ยังไม่มีลายเซ็น — วาด อัปโหลด หรือเว้นไว้เซ็นมือหลังพิมพ์"}</span>}
        </div>
      )}
      {!disabled && !drawing && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setDrawing(true)} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <PenLine aria-hidden="true" /> วาดลายเซ็น
          </button>
          <button type="button" onClick={() => fileRef.current?.click()} className={buttonVariants({ variant: "outline", size: "sm" })}>
            <ImageUp aria-hidden="true" /> อัปโหลดรูป
          </button>
          {shown && (
            <button type="button" onClick={() => onChange({ dataUrl: null, clear: true })} className={buttonVariants({ variant: "ghost", size: "sm" })}>
              <Trash2 aria-hidden="true" /> ลบ
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="sr-only" tabIndex={-1} aria-label={`อัปโหลดรูปลายเซ็น ${label}`} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      )}
      {(uploadError || error) && (
        <p role="alert" className="text-sm text-danger">
          {uploadError || error}
        </p>
      )}
    </div>
  );
}
