"use client";

import { useState, useTransition } from "react";
import { changePairPort } from "@/app/(app)/bandwidth/actions";
import { inputCls } from "@/components/customers/form-bits";
import { panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import { pairPortText, type PairPort } from "@/lib/bandwidth/pairs";
import { cn } from "@/lib/utils";

/** แก้ไขคู่ของ port: เลือก port อีกปลายตัวอื่น หรือแยกคู่ — ต้องระบุเหตุผล (บันทึกใน audit log พร้อมผู้แก้/เวลา) */
export function PairEditSheet({ routeId, port, side, partner, candidates, onClose }: { routeId: string; port: PairPort; side: "ต้นทาง" | "ปลายทาง"; partner: string; candidates: PairPort[]; onClose: () => void }) {
  const other = side === "ต้นทาง" ? "ปลายทาง" : "ต้นทาง";
  const [pick, setPick] = useState<string | null>(null); // "" = แยกคู่
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const [saving, start] = useTransition();
  const save = () =>
    start(async () => {
      if (pick === null) return setErr(`เลือก port ${other}ที่จะคู่ด้วย หรือเลือกแยกคู่`);
      if (!reason.trim()) return setErr("ระบุเหตุผลที่แก้ไขคู่");
      const r = await changePairPort(routeId, port.id, pick, reason);
      if (!r.ok) return setErr(r.message ?? Object.values(r.errors ?? {})[0] ?? "บันทึกไม่สำเร็จ");
      onClose();
    });
  const opt = "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-input bg-surface px-3.5 py-2 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";
  return (
    <SidePanel open onClose={onClose} eyebrow={`${side} ${pairPortText(port)}`} title="แก้ไขคู่ port">
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-5">
          <p className="text-sm text-ink-muted">
            ตอนนี้คู่กับ <span className="font-medium text-ink">{partner}</span>
          </p>
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-sm font-medium">เปลี่ยนเป็น port {other}</legend>
            {candidates.map((c) => (
              <label key={c.id} className={opt}>
                <input type="radio" name="pick" className="accent-primary" checked={pick === c.id} onChange={() => setPick(c.id)} />
                <span className="break-words">{pairPortText(c)}</span>
              </label>
            ))}
            {!candidates.length && <p className="text-sm text-ink-muted">ไม่มี port {other}อื่นของเส้นทางนี้ให้เลือก — เพิ่ม port ที่ใช้งานก่อน หรือเลือกแยกคู่</p>}
            <label className={opt}>
              <input type="radio" name="pick" className="accent-primary" checked={pick === ""} onChange={() => setPick("")} />
              แยกคู่ (ไม่มีคู่)
            </label>
          </fieldset>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pair-reason" className="text-sm font-medium">
              เหตุผลที่แก้ไข <span className="text-danger">*</span>
            </label>
            <textarea id="pair-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={cn(inputCls, "py-2 text-sm")} />
            <p className="text-xs text-ink-muted">บันทึกในประวัติการแก้ไข (audit log) พร้อมผู้แก้และเวลา</p>
          </div>
          {err && (
            <p role="alert" className="text-sm text-danger">
              {err}
            </p>
          )}
        </div>
        <div className={cn(panelFooter, "mt-auto")}>
          <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
          <button type="button" disabled={saving} onClick={save} className={buttonVariants({ size: "lg" })}>
            {saving ? "กำลังบันทึก…" : "บันทึกการแก้ไขคู่"}
          </button>
        </div>
      </div>
    </SidePanel>
  );
}
