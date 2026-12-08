"use client";

import { FormSelect } from "@/components/ui/form-select";
import { Pencil, Plus } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { createRoute, type FormState, updateRoute } from "@/app/(app)/bandwidth/actions";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { PointInput } from "@/components/contracts/form/point-input";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { RouteFormOptions } from "@/lib/bandwidth/load-routes";
import { normNode } from "@/lib/contracts/routes";
import { cn } from "@/lib/utils";

export type RouteFormValues = {
  origin: string;
  destination: string | null;
  originSiteId: string | null;
  destinationSiteId: string | null;
  regionId: string | null;
  province: string | null;
  district: string | null;
  note: string | null;
};

const choice =
  "flex min-h-11 cursor-pointer items-center gap-2.5 rounded-control border border-input bg-surface px-3.5 text-sm has-checked:border-brand-purple has-checked:bg-brand-purple-soft has-checked:font-semibold has-checked:text-primary has-focus-visible:ring-2 has-focus-visible:ring-ring";

/** ปุ่ม + แผงฟอร์มเส้นทาง: ไม่มี routeId = เพิ่มเส้นทางใหม่ (สำเร็จแล้วไปหน้าเส้นทาง), มี routeId = แก้ไข */
export function RouteFormButton({ routeId, initial, options }: { routeId?: string; initial?: RouteFormValues; options: RouteFormOptions }) {
  const [open, setOpen] = useState(false);
  const editing = !!routeId;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={buttonVariants({ size: "lg" })}>
        {editing ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />} {editing ? "แก้ไขเส้นทาง" : "เพิ่มเส้นทาง"}
      </button>
      <SidePanel open={open} onClose={() => setOpen(false)} eyebrow={initial?.origin} title={editing ? "แก้ไขเส้นทาง" : "เพิ่มเส้นทาง Bandwidth"}>
        {open && <RouteForm routeId={routeId} initial={initial} options={options} onDone={() => setOpen(false)} />}
      </SidePanel>
    </>
  );
}

type Site = RouteFormOptions["sites"][number];

/** ช่องชื่อจุด: ค้นหาจากสถานที่ในทะเบียน (เลือกแล้วผูกสถานที่ให้) หรือพิมพ์ชื่อใหม่ได้ — name/siteId ส่งไปกับฟอร์ม */
function SiteNameField({ id, label, value, onChange, siteId, error, sites, placeholder }: { id: string; label: string; value: string; onChange: (v: string) => void; siteId: string | null; error?: string; sites: Site[]; placeholder: string }) {
  const props = fieldProps(id, error);
  return (
    <Field id={id} label={label} required error={error} hint={value.trim() ? (siteId ? "ผูกกับสถานที่ในทะเบียนแล้ว (เขต/จังหวัดมาจากสถานที่)" : "ชื่อใหม่ — ยังไม่ผูกสถานที่ในทะเบียน") : "พิมพ์เพื่อค้นหาสถานที่ หรือพิมพ์ชื่อใหม่"}>
      <PointInput id={id} label={label} value={value} onChange={onChange} points={sites.map((s) => s.name)} placeholder={placeholder} invalid={!!error} describedBy={props["aria-describedby"]} inputClassName={cn(inputCls, "h-11")} />
      <input type="hidden" name={id} value={value} />
      <input type="hidden" name={id === "origin" ? "originSiteId" : "destinationSiteId"} value={siteId ?? ""} />
    </Field>
  );
}

function RouteForm({ routeId, initial, options, onDone }: { routeId?: string; initial?: RouteFormValues; options: RouteFormOptions; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(routeId ? updateRoute.bind(null, routeId) : createRoute, {});
  const e = state.errors ?? {};
  const [two, setTwo] = useState(!!initial?.destination);
  const [origin, setOrigin] = useState(initial?.origin ?? "");
  const [destination, setDestination] = useState(initial?.destination ?? "");
  const [regionId, setRegionId] = useState(initial?.regionId ?? "");
  const [province, setProvince] = useState(initial?.province ?? "");
  const [district, setDistrict] = useState(initial?.district ?? "");
  const siteOf = (name: string) => options.sites.find((x) => normNode(x.name) === normNode(name)) ?? null;
  // ชื่อที่แก้ไม่ตรงชื่อสถานที่แล้ว = ไม่ผูก; ชื่อเดิมของเส้นทางที่ผูกด้วยชื่ออื่นยังคงผูกไว้
  const originSiteId = siteOf(origin)?.id ?? (origin === initial?.origin ? (initial?.originSiteId ?? null) : null);
  const destinationSiteId = two ? (siteOf(destination)?.id ?? (destination === initial?.destination ? (initial?.destinationSiteId ?? null) : null)) : null;
  // เลือกสถานที่ในทะเบียน → เติมเขต/จังหวัด/อำเภอให้อัตโนมัติ (แก้ต่อเองได้)
  const fill = (site: Site | null) => {
    if (!site) return;
    setRegionId(site.regionId ?? "");
    setProvince(site.province ?? "");
    setDistrict(site.district ?? "");
  };

  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={cn(panelBody, "[&>*]:shrink-0")}>
        <FormMessage message={state.message} />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">ลักษณะเส้นทาง</legend>
          <div className="grid gap-2">
            {[
              [false, "จุดเดียว"],
              [true, "ต้นทาง → ปลายทาง"],
            ].map(([v, label]) => (
              <label key={String(v)} className={choice}>
                <input type="radio" name="mode" value={v ? "pair" : "single"} checked={two === v} onChange={() => setTwo(v as boolean)} className="accent-primary" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <SiteNameField
          id="origin"
          label={two ? "ต้นทาง" : "ชื่อจุด"}
          value={origin}
          onChange={(v) => {
            setOrigin(v);
            fill(siteOf(v));
          }}
          siteId={originSiteId}
          error={e.origin ?? e.originSiteId}
          sites={options.sites}
          placeholder={two ? "ค้นหาหรือพิมพ์ชื่อต้นทาง" : "ค้นหาหรือพิมพ์ชื่อจุด"}
        />
        {two && (
          <SiteNameField
            id="destination"
            label="ปลายทาง"
            value={destination}
            onChange={(v) => {
              setDestination(v);
              if (!siteOf(origin)) fill(siteOf(v));
            }}
            siteId={destinationSiteId}
            error={e.destination ?? e.destinationSiteId}
            sites={options.sites}
            placeholder="ค้นหาหรือพิมพ์ชื่อปลายทาง"
          />
        )}

        <Field id="regionId" label="เขต (กฟภ.)" error={e.regionId}>
          <FormSelect {...fieldProps("regionId", e.regionId)} value={regionId} onChange={(x) => setRegionId(x.target.value)} className={cn(inputCls, "h-11 pr-8")}>
            <option value="">— ไม่ระบุ —</option>
            {options.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} {r.office}
              </option>
            ))}
          </FormSelect>
        </Field>
        <Field id="province" label="จังหวัด" error={e.province}>
          <input {...fieldProps("province", e.province)} value={province} onChange={(x) => setProvince(x.target.value)} maxLength={100} className={cn(inputCls, "h-11")} />
        </Field>
        <Field id="district" label="อำเภอ" error={e.district}>
          <input {...fieldProps("district", e.district)} value={district} onChange={(x) => setDistrict(x.target.value)} maxLength={100} className={cn(inputCls, "h-11")} />
        </Field>
        <Field id="note" label="หมายเหตุ" error={e.note}>
          <textarea {...fieldProps("note", e.note)} defaultValue={initial?.note ?? ""} rows={3} maxLength={500} className={cn(inputCls, "min-h-24 py-2.5 leading-relaxed")} />
        </Field>
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : routeId ? "บันทึก" : "เพิ่มเส้นทาง"}
        </button>
      </div>
    </form>
  );
}
