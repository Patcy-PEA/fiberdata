"use client";

import { FormSelect } from "@/components/ui/form-select";
import { ChevronDown, ChevronUp, Paperclip, Pencil, Plus, Trash2 } from "lucide-react";
import { Fragment, useActionState, useEffect, useState } from "react";
import { addAsset, deleteAsset, type FormState, updateAsset } from "@/app/(app)/sites/actions";
import { ConfirmDelete } from "@/components/customers/confirm-delete";
import { Field, fieldProps, FormMessage, inputCls } from "@/components/customers/form-bits";
import { ACCEPT, fileIconBtn } from "@/components/fiber/file-bits";
import { keepValues, panelBody, panelFooter, SidePanel } from "@/components/fiber/side-panel";
import { buttonVariants } from "@/components/ui/button";
import { SheetClose } from "@/components/ui/sheet";
import type { AssetOwnerType } from "@/generated/prisma/enums";
import type { ChangeEvent } from "react";
import { toDmyBE } from "@/lib/contracts/validate";
import { formatDmyBE } from "@/lib/format";
import type { SiteAssetRow, SiteDetail } from "@/lib/sites/load";
import { cn } from "@/lib/utils";
import { fileInputCls, MULTI_HINT, SiteFiles } from "./site-files";

type Owner = SiteDetail["owners"][number];

const OWNER_LABEL: Record<AssetOwnerType, string> = { PEA: "กฟภ.", CUSTOMER: "บริษัท", OTHER: "อื่น ๆ" };
const OWNER_ORDER: AssetOwnerType[] = ["PEA", "CUSTOMER", "OTHER"];

const chip = (on: boolean) =>
  cn(
    "inline-flex h-9 items-center rounded-full px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
    on ? "bg-primary font-medium text-primary-foreground" : "border border-input bg-surface text-ink hover:border-brand-purple/40",
  );

function OwnerPill({ a, owners }: { a: SiteAssetRow; owners: Owner[] }) {
  if (a.ownerType === "PEA")
    return (
      <>
        <span className="inline-flex rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">กฟภ.</span>
        {a.ownerName && <span className="mt-1 block text-xs break-words text-ink-subtle">{a.ownerName}</span>}
      </>
    );
  if (a.ownerType === "CUSTOMER") {
    const nos = owners.find((o) => o.id === a.ownerCustomerId)?.contractNos ?? [];
    return (
      <>
        <span className="inline-flex rounded-full bg-svc-site/15 px-2.5 py-0.5 text-xs font-medium break-words text-primary">{a.ownerLabel}</span>
        <span className="mt-1 block text-xs text-ink-subtle">บริษัท{nos.length > 0 && ` · ${nos.join(", ")}`}</span>
      </>
    );
  }
  return (
    <>
      <span className="inline-flex rounded-full border border-input bg-cream px-2.5 py-0.5 text-xs font-medium break-words">{a.ownerLabel}</span>
      <span className="mt-1 block text-xs text-ink-subtle">อื่น ๆ (กรอกเอง)</span>
    </>
  );
}

/** ทรัพย์สิน/อุปกรณ์ในสถานที่ — เพิ่มทีละรายการ แนบไฟล์ได้ทุกรายการ (กบท. และ กบข./กดส.) */
export function AssetsCard({ siteId, siteName, assets, owners, canEdit }: { siteId: string; siteName: string; assets: SiteAssetRow[]; owners: Owner[]; canEdit: boolean }) {
  const [filter, setFilter] = useState<AssetOwnerType | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<SiteAssetRow | null>(null);

  const counts = OWNER_ORDER.map((t) => ({ t, n: assets.filter((a) => a.ownerType === t).length })).filter((c) => c.n > 0);
  const rows = filter ? assets.filter((a) => a.ownerType === filter) : assets;
  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <section aria-labelledby="assets-title" className="rounded-card border border-border bg-card shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider px-5 py-4">
        <div className="min-w-0 flex-1 basis-60">
          <h2 id="assets-title" className="text-lg font-semibold">
            ทรัพย์สินและอุปกรณ์
          </h2>
          <p className="text-sm text-ink-muted">{assets.length ? `${assets.length} รายการ · ` : ""}อุปกรณ์หรือทรัพย์สินที่ติดตั้งในสถานที่นี้ แนบเอกสารได้ทุกรายการ</p>
        </div>
        {canEdit && (
          <button type="button" onClick={() => setAdding(true)} className={buttonVariants()}>
            <Plus aria-hidden="true" /> เพิ่มทรัพย์สิน
          </button>
        )}
      </div>

      {assets.length === 0 ? (
        <p className="px-5 py-10 text-center text-sm text-ink-muted">ยังไม่มีข้อมูลทรัพย์สิน{canEdit ? " — กด “เพิ่มทรัพย์สิน” เพื่อบันทึกรายการแรก" : ""}</p>
      ) : (
        <>
          {counts.length > 1 && (
            <div role="group" aria-label="กรองตามเจ้าของทรัพย์สิน" className="flex flex-wrap gap-2 px-5 pt-4">
              <button type="button" aria-pressed={filter === null} onClick={() => setFilter(null)} className={chip(filter === null)}>
                ทั้งหมด {assets.length}
              </button>
              {counts.map(({ t, n }) => (
                <button key={t} type="button" aria-pressed={filter === t} onClick={() => setFilter(t)} className={chip(filter === t)}>
                  {OWNER_LABEL[t]} {n}
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 overflow-x-auto pb-2">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-divider text-xs text-ink-muted">
                  <th scope="col" className="py-2.5 pr-3 pl-5 font-semibold">
                    วันที่ติดตั้ง
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    ชื่อทรัพย์สิน
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    เจ้าของทรัพย์สิน
                  </th>
                  <th scope="col" className="px-3 py-2.5 font-semibold">
                    ไฟล์
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    <span className="sr-only">จัดการ</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a, i) => {
                  const open = expanded.has(a.id);
                  return (
                    <Fragment key={a.id}>
                      <tr className={cn(i > 0 && "border-t border-divider", open && "bg-brand-purple-soft")}>
                        <td className="py-3.5 pr-3 pl-5 align-top whitespace-nowrap tabular-nums">
                          <p>{formatDmyBE(a.installedAt)}</p>
                          <p className="text-xs text-ink-subtle">บันทึกโดย {a.createdBy}</p>
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <p className="text-base font-semibold break-words text-primary">{a.name}</p>
                          {a.detail && <p className="break-words whitespace-pre-line text-ink-muted">{a.detail}</p>}
                        </td>
                        <td className="px-3 py-3.5 align-top">
                          <OwnerPill a={a} owners={owners} />
                        </td>
                        <td className="px-3 py-2.5 align-top">
                          <button
                            type="button"
                            onClick={() => toggle(a.id)}
                            aria-expanded={open}
                            aria-controls={`asset-files-${a.id}`}
                            aria-label={`ไฟล์ของ ${a.name} ${a.files.length} ไฟล์`}
                            className={cn(
                              "inline-flex h-9 items-center gap-1 rounded-control px-2 whitespace-nowrap outline-none hover:bg-brand-purple-tint focus-visible:ring-2 focus-visible:ring-ring",
                              open ? "font-medium text-primary" : a.files.length ? "text-ink" : "text-ink-muted",
                            )}
                          >
                            <Paperclip className="size-4" aria-hidden="true" />
                            {a.files.length || (canEdit ? "แนบ" : "0")}
                            {open ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
                          </button>
                        </td>
                        <td className="py-2.5 pr-4 text-right align-top whitespace-nowrap">
                          {canEdit && (
                            <div className="inline-flex items-center">
                              <button type="button" onClick={() => setEditing(a)} aria-label={`แก้ไข ${a.name}`} title="แก้ไข" className={fileIconBtn}>
                                <Pencil className="size-4" aria-hidden="true" />
                              </button>
                              <ConfirmDelete
                                action={deleteAsset.bind(null, siteId, a.id)}
                                title="ลบทรัพย์สิน?"
                                description={`ลบ ${a.name}${a.files.length ? ` พร้อมไฟล์แนบ ${a.files.length} ไฟล์` : ""} — ประวัติการลบจะถูกบันทึกไว้`}
                                triggerLabel={`ลบ ${a.name}`}
                                triggerClassName={fileIconBtn}
                                trigger={<Trash2 className="size-4" aria-hidden="true" />}
                              />
                            </div>
                          )}
                        </td>
                      </tr>
                      {open && (
                        <tr id={`asset-files-${a.id}`} className="bg-brand-purple-soft">
                          <td colSpan={5} className="px-5 pb-4">
                            <SiteFiles
                              siteId={siteId}
                              assetId={a.id}
                              files={a.files}
                              canEdit={canEdit}
                              eyebrow={a.name}
                              attachLabel="แนบไฟล์เพิ่ม"
                              className="overflow-hidden rounded-control border border-border bg-card"
                              pad="px-3"
                            />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {canEdit && (
        <>
          <SidePanel open={adding} onClose={() => setAdding(false)} eyebrow={siteName} title="เพิ่มทรัพย์สิน">
            {adding && <AssetForm siteId={siteId} owners={owners} onDone={() => setAdding(false)} />}
          </SidePanel>
          <SidePanel open={editing !== null} onClose={() => setEditing(null)} eyebrow={siteName} title="แก้ไขทรัพย์สิน">
            {editing && <AssetForm key={editing.id} siteId={siteId} owners={owners} asset={editing} onDone={() => setEditing(null)} />}
          </SidePanel>
        </>
      )}
    </section>
  );
}

const ownerBtn = (on: boolean) =>
  cn(
    "flex h-11 cursor-pointer items-center justify-center rounded-control border text-base outline-none has-focus-visible:ring-2 has-focus-visible:ring-ring",
    on ? "border-2 border-primary bg-brand-purple-tint font-medium text-primary" : "border-input bg-surface hover:border-brand-purple/40",
  );

function AssetForm({ siteId, owners, asset, onDone }: { siteId: string; owners: Owner[]; asset?: SiteAssetRow; onDone: () => void }) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(async (prev, fd) => {
    try {
      return asset ? await updateAsset(siteId, asset.id, prev, fd) : await addAsset(siteId, prev, fd);
    } catch {
      return { message: "บันทึกไม่สำเร็จ — ไฟล์อาจใหญ่เกินไป หรือการเชื่อมต่อขัดข้อง" };
    }
  }, {});
  const [owner, setOwner] = useState<AssetOwnerType>(asset?.ownerType ?? (owners.length ? "CUSTOMER" : "PEA"));
  const e = state.errors ?? {};
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);

  const customerHint = "เลือกจากรายชื่อบริษัท — หน่วยงานหรือเจ้าของที่ไม่ได้อยู่ในรายการ เลือก “อื่น ๆ” แล้วพิมพ์ชื่อเอง";

  return (
    <form onSubmit={keepValues(formAction)} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className={panelBody}>
        <FormMessage message={state.message} />
        <Field id="name" label="ชื่อทรัพย์สิน" required error={e.name}>
          <input {...fieldProps("name", e.name)} defaultValue={asset?.name ?? ""} required maxLength={200} placeholder="เช่น ตู้ Rack 42U, ODF 24 core, UPS 3 kVA" className={cn(inputCls, "h-11")} />
        </Field>
        <Field id="installedAt" label="วันที่ติดตั้งอุปกรณ์" required hint="วว/ดด/ปปปป (พ.ศ.)" error={e.installedAt}>
          <input {...fieldProps("installedAt", e.installedAt, "วว/ดด/ปปปป (พ.ศ.)")} defaultValue={asset ? toDmyBE(asset.installedAt) : ""} onChange={formatDmyInput} required inputMode="numeric" maxLength={10} placeholder="11/02/2569" className={cn(inputCls, "h-11 tabular-nums")} />
        </Field>
        <Field id="detail" label="รายละเอียด / ตำแหน่ง" error={e.detail}>
          <textarea {...fieldProps("detail", e.detail)} defaultValue={asset?.detail ?? ""} rows={3} maxLength={1000} placeholder="เช่น ยี่ห้อ รุ่น หมายเลขเครื่อง ตำแหน่งในตู้" className={cn(inputCls, "min-h-20 py-2.5 leading-relaxed")} />
        </Field>

        <fieldset aria-describedby={e.ownerType ? "ownerType-error" : undefined}>
          <legend className="mb-1.5 text-sm font-medium">
            เจ้าของทรัพย์สิน{" "}
            <span className="text-danger" aria-hidden="true">
              *
            </span>
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {OWNER_ORDER.map((t) => (
              <label key={t} className={ownerBtn(owner === t)}>
                <input type="radio" name="ownerType" value={t} checked={owner === t} onChange={() => setOwner(t)} className="sr-only" />
                {OWNER_LABEL[t]}
              </label>
            ))}
          </div>
          {e.ownerType && (
            <p id="ownerType-error" className="mt-1.5 text-sm text-danger">
              {e.ownerType}
            </p>
          )}
        </fieldset>
        {owner === "CUSTOMER" && (
          <Field id="ownerCustomerId" label="บริษัท" required hint={customerHint} error={e.ownerCustomerId}>
            <FormSelect {...fieldProps("ownerCustomerId", e.ownerCustomerId, customerHint)} defaultValue={asset?.ownerCustomerId ?? owners[0]?.id ?? ""} className={cn(inputCls, "h-11 pr-8")}>
              {owners.length === 0 && <option value="">— ไม่มีบริษัท —</option>}
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.companyName}
                  {o.contractNos.length ? ` · ${o.contractNos.join(", ")}` : ""}
                </option>
              ))}
            </FormSelect>
          </Field>
        )}
        {owner === "PEA" && (
          <Field id="ownerName" label="หน่วยงาน" required error={e.ownerName}>
            <input
              {...fieldProps("ownerName", e.ownerName)}
              defaultValue={asset?.ownerType === "PEA" ? (asset.ownerName ?? "") : ""}
              required
              maxLength={200}
              placeholder="เช่น กฟฉ.3 นครราชสีมา, ฝ่ายเทคนิค"
              className={cn(inputCls, "h-11")}
            />
          </Field>
        )}
        {owner === "OTHER" && (
          <Field id="ownerName" label="ชื่อเจ้าของ" required error={e.ownerName}>
            <input
              {...fieldProps("ownerName", e.ownerName)}
              defaultValue={asset?.ownerType === "OTHER" ? asset.ownerLabel : ""}
              required
              maxLength={200}
              placeholder="เช่น หจก. ผู้รับเหมาตัวอย่าง"
              className={cn(inputCls, "h-11")}
            />
          </Field>
        )}

        {!asset && (
          <Field id="files" label="ไฟล์แนบ (ไม่บังคับ แนบเพิ่มภายหลังได้)" hint={MULTI_HINT} error={e.files}>
            <input {...fieldProps("files", e.files, MULTI_HINT)} type="file" multiple accept={ACCEPT} className={fileInputCls} />
          </Field>
        )}
      </div>
      <div className={panelFooter}>
        <SheetClose className={buttonVariants({ variant: "outline", size: "lg" })}>ยกเลิก</SheetClose>
        <button type="submit" disabled={pending} className={buttonVariants({ size: "lg" })}>
          {pending ? "กำลังบันทึก…" : "บันทึก"}
        </button>
      </div>
    </form>
  );
}

/** พิมพ์ตัวเลขล้วน → ใส่ "/" ให้เอง (วว/ดด/ปปปป) */
function formatDmyInput(e: ChangeEvent<HTMLInputElement>) {
  const d = e.target.value.replace(/\D/g, "").slice(0, 8);
  e.target.value = d.length > 4 ? `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}` : d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
}
