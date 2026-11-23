"use client";

import { Pencil, Plus } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { createDevice, type FormState, updateDevice } from "@/app/(app)/bandwidth/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { BandwidthDeviceKind } from "@/generated/prisma/enums";
import type { DeviceFormOptions } from "@/lib/bandwidth/load";
import { DEFAULT_PORTS, DEVICE_KIND_LABEL, MAX_PORTS } from "@/lib/bandwidth/standard";
import { cn } from "@/lib/utils";

export type SiteChoice = { role: string; name: string; siteId: string | null };
export type DeviceFormValues = { siteId: string; kind: BandwidthDeviceKind; name: string; standard: boolean; atOffice: boolean; portCount: number; note: string | null };

const choice =
  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-input bg-surface px-3.5 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";

/** ปุ่ม + แผงฟอร์มอุปกรณ์: ไม่มี deviceId = เพิ่มอุปกรณ์ใหม่ */
export function DeviceFormButton({ deviceId, initial, options, defaultSiteId, siteChoices, defaultKind }: { deviceId?: string; initial?: DeviceFormValues; options: DeviceFormOptions; /** เพิ่มอุปกรณ์จากหน้าจุด — เลือกสถานที่ให้ล่วงหน้า */ defaultSiteId?: string; /** เพิ่มจากหน้าวงจร — เลือกสถานที่ได้เฉพาะปลายของวงจร (แทนรายการสถานที่ทั้งระบบ) */ siteChoices?: SiteChoice[]; /** ชนิดเริ่มต้นตอนเพิ่มใหม่ (วงจรของคู่สัญญา → Access Switch) */ defaultKind?: BandwidthDeviceKind }) {
  const [open, setOpen] = useState(false);
  const editing = !!deviceId;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ size: "lg" })}>
        {editing ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />} {editing ? "แก้ไขอุปกรณ์" : "เพิ่มอุปกรณ์"}
      </button>
      <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={initial?.name} title={editing ? "แก้ไขอุปกรณ์" : "เพิ่มอุปกรณ์ Bandwidth"}>
        {open && <DeviceForm deviceId={deviceId} initial={initial} options={options} defaultSiteId={defaultSiteId} siteChoices={siteChoices} defaultKind={defaultKind} onDone={() => setOpen(false)} />}
      </SidePanel>
    </>
  );
}

function DeviceForm({ deviceId, initial, options, defaultSiteId, siteChoices, defaultKind, onDone }: { deviceId?: string; initial?: DeviceFormValues; options: DeviceFormOptions; defaultSiteId?: string; siteChoices?: SiteChoice[]; defaultKind?: BandwidthDeviceKind; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(deviceId ? updateDevice.bind(null, deviceId) : createDevice, {});
  const e = state.errors ?? {};
  const firstSite = siteChoices?.find((c) => c.siteId)?.siteId ?? null;
  const [kind, setKind] = useState<BandwidthDeviceKind>(initial?.kind ?? defaultKind ?? "ROUTER");
  const [standard, setStandard] = useState(initial?.standard ?? true);
  const [atOffice, setAtOffice] = useState(initial?.atOffice ?? false);
  const [portCount, setPortCount] = useState(String(initial?.portCount ?? DEFAULT_PORTS[defaultKind ?? "ROUTER"]));

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  // เลือกชนิด/มาตรฐาน → ตั้งจำนวน port ตามมาตรฐาน (แก้เองต่อได้)
  const pickKind = (k: BandwidthDeviceKind) => {
    setKind(k);
    if (standard) setPortCount(String(DEFAULT_PORTS[k]));
  };
  const pickStandard = (on: boolean) => {
    setStandard(on);
    if (on) setPortCount(String(DEFAULT_PORTS[kind]));
  };
  const countHint = standard ? `มาตรฐาน กฟภ. ${DEFAULT_PORTS[kind]} port — เพิ่ม/ลดได้` : `1–${MAX_PORTS} port`;

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={cn(panelBody, "[&>*]:shrink-0")}>
        <FormMessage message={state.message} />
        {siteChoices ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">
              ติดตั้งที่ <span className="text-danger" aria-hidden="true">*</span>
            </legend>
            {siteChoices.map((c) => (
              <label key={c.role} className={cn(choice, !c.siteId && "cursor-not-allowed opacity-60")}>
                <input type="radio" name="siteId" value={c.siteId ?? ""} defaultChecked={c.siteId !== null && c.siteId === firstSite} disabled={!c.siteId} className="accent-primary" />
                <span className="min-w-0 break-words">
                  {c.role}: {c.name}
                  {!c.siteId && <span className="block text-xs font-normal text-ink-muted">ยังไม่มีในทะเบียนสถานที่ — เพิ่มที่หน้าสถานที่ (หรือใส่ชื่ออื่น) ก่อน</span>}
                </span>
              </label>
            ))}
            {e.siteId && <p className="text-sm text-danger">{e.siteId}</p>}
          </fieldset>
        ) : (
        <Field id="siteId" label="สถานที่ติดตั้ง" required error={e.siteId}>
          <select {...fieldProps("siteId", e.siteId)} defaultValue={initial?.siteId ?? defaultSiteId ?? ""} required className={cn(inputCls, "h-11 pr-8")}>
            <option value="" disabled>
              — เลือกสถานที่ —
            </option>
            {options.sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </Field>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">
            ชนิดอุปกรณ์ <span className="text-danger" aria-hidden="true">*</span>
          </legend>
          <div className="grid gap-2">
            {(Object.keys(DEVICE_KIND_LABEL) as BandwidthDeviceKind[]).map((k) => (
              <label key={k} className={choice}>
                <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => pickKind(k)} className="accent-primary" />
                {DEVICE_KIND_LABEL[k]}
              </label>
            ))}
          </div>
          {e.kind && <p className="text-sm text-danger">{e.kind}</p>}
        </fieldset>

        <Field id="name" label="ชื่ออุปกรณ์" required error={e.name}>
          <input {...fieldProps("name", e.name)} defaultValue={initial?.name ?? ""} maxLength={200} placeholder={kind === "ROUTER" ? "เช่น IP Access Router ตู้ที่ 1" : "เช่น OT Switch ตู้ที่ 1"} className={cn(inputCls, "h-11")} />
        </Field>

        <label className={cn(choice, "items-start py-3")}>
          <input type="checkbox" name="standard" value="1" checked={standard} onChange={(x) => pickStandard(x.target.checked)} className="mt-0.5 accent-primary" />
          <span>
            ใช้ค่ามาตรฐาน กฟภ.
            <span className="block text-sm font-normal text-ink-muted">จำนวน port และชื่อการใช้งานแนะนำแต่ละ port (เป็นคำแนะนำ ย้าย/เปลี่ยนการใช้งานได้)</span>
          </span>
        </label>

        {standard && kind === "ROUTER" && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">ติดตั้งที่ (ชื่อแนะนำตามตารางมาตรฐาน)</legend>
            <div className="grid grid-cols-2 gap-2">
              {[
                [false, "สถานีไฟฟ้า"],
                [true, "สำนักงานการไฟฟ้า"],
              ].map(([v, label]) => (
                <label key={String(v)} className={choice}>
                  <input type="radio" name="atOffice" value={v ? "1" : ""} checked={atOffice === v} onChange={() => setAtOffice(v as boolean)} className="accent-primary" />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <Field id="portCount" label="จำนวน port" required hint={countHint} error={e.portCount}>
          <input
            {...fieldProps("portCount", e.portCount, countHint)}
            value={portCount}
            onChange={(x) => setPortCount(x.target.value)}
            inputMode="numeric"
            className={cn(inputCls, "h-11 w-32 tabular-nums")}
          />
        </Field>

        <Field id="note" label="หมายเหตุ" error={e.note}>
          <textarea {...fieldProps("note", e.note)} defaultValue={initial?.note ?? ""} rows={3} maxLength={1000} placeholder="เช่น ยี่ห้อ/รุ่น, ตำแหน่งในตู้" className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending || (!!siteChoices && !firstSite)} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : deviceId ? "บันทึก" : "เพิ่มอุปกรณ์"}
        </button>
      </div>
    </form>
  );
}
