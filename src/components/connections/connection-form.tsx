"use client";

import { Check, Plus, Send, TriangleAlert, Undo2 } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useMemo, useState, type ReactNode } from "react";
import { deleteConnection, reopenConnection, saveAndSendConnection, saveConnectionDraft, type ConnectionFormState } from "@/app/(app)/connections/actions";
import { Field, FormMessage, inputCls } from "@/components/customers/form-bits";
import { CustomerCombobox } from "@/components/contracts/form/customer-combobox";
import { QuickCustomerSheet } from "@/components/contracts/form/quick-customer-sheet";
import { DatePicker } from "@/components/quotations/date-picker";
import { buttonVariants } from "@/components/ui/button";
import { FormSelect } from "@/components/ui/form-select";
import { SERVICE_DOT, SERVICE_TINT } from "@/components/contracts/badges";
import { SERVICE_TITLE } from "@/lib/connections/columns";
import { introParts } from "@/lib/connections/document";
import type { ConnectionOptions } from "@/lib/connections/load";
import { emptyConnectionLine, groupByService, type ConnectionDraft, type ConnectionLineDraft } from "@/lib/connections/validate";
import { SERVICE_ORDER, SERVICE_TYPES } from "@/lib/contracts/labels";
import type { SegmentFile } from "@/lib/fiber/load";
import { fmtSheetDate } from "@/lib/quotations/billing-sheet";
import { cn } from "@/lib/utils";
import { FileMenu } from "./file-menu";
import { FilePreviews } from "./file-previews";
import { ServiceTable } from "./service-table";
import { SentSheet } from "./sent-sheet";
import { SignatureField } from "./signature-field";
import { StatusBadge } from "./status-badge";

const field = cn(inputCls, "h-11");
const heading = "text-[17px] font-semibold text-primary";

export function ConnectionForm({
  id,
  options,
  initial,
  status,
  sentAt,
  quotationId,
  peaSignatureUrl,
  companySignatureUrl,
  canManage,
  canMakeQuotation,
  files = [],
  fileMode = false,
  filesPanel,
}: {
  id: string | null;
  options: ConnectionOptions;
  initial: ConnectionDraft;
  status: "DRAFT" | "SENT" | "QUOTED";
  sentAt: string | null;
  quotationId: string | null;
  peaSignatureUrl: string | null;
  companySignatureUrl: string | null;
  canManage: boolean;
  canMakeQuotation: boolean;
  /** ไฟล์ที่บริษัทกรอกมา (แนบกับใบ) */
  files?: SegmentFile[];
  /** ใบที่เริ่มจากไฟล์ (มีไฟล์ ไม่มีรายการบริการ): แสดงตัวอย่างไฟล์ + รายละเอียดสั้น ๆ แทนฟอร์มเต็ม */
  fileMode?: boolean;
  /** แผงไฟล์แนบ (แนบ/ดู/แก้/ลบ) จากหน้าเพจ — วางในฟอร์มให้ใกล้ส่วนลงชื่อ */
  filesPanel?: ReactNode;
}) {
  const [d, setD] = useState(initial);
  // ค่าที่บันทึกล่าสุด (ตอน mount; การบันทึกสำเร็จจะ redirect มาหน้านี้ใหม่) — ใช้เช็กว่ามีการแก้ไขที่ยังไม่บันทึก
  const [savedJson] = useState(() => JSON.stringify(initial));
  const dirty = JSON.stringify(d) !== savedJson;
  const [state, run, pending] = useActionState((prev: ConnectionFormState, fd: FormData) => (fd.get("intent") === "send" ? saveAndSendConnection : saveConnectionDraft)(id, prev, fd), {});
  const [reopening, setReopening] = useState(false);
  const [reason, setReason] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [customers, setCustomers] = useState(options.customers);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickName, setQuickName] = useState("");
  const errors = state.errors ?? {};
  const readOnly = !canManage || status !== "DRAFT";
  const set = (patch: Partial<ConnectionDraft>) => setD((x) => ({ ...x, ...patch }));
  // ค่าที่เติมให้อัตโนมัติ: ผู้ยืนยันฝั่งบริษัทตามชื่อผู้แทน/ชื่อบริษัทที่เลือก — ตามค่าต่อไปจนกว่าผู้ใช้จะแก้เอง
  const followSigner = (field: "companySignerName" | "companySignerDivision", prev: string, next: string) => (d[field] === "" || d[field] === prev ? { [field]: next } : {});
  const setLine = (i: number, patch: Partial<ConnectionLineDraft>) => set({ lines: d.lines.map((l, k) => (k === i ? { ...l, ...patch } : l)) });

  // ส่งแล้วผิด → เลื่อนไปช่องแรกที่ผิด
  const firstError = Object.keys(errors)[0];
  useEffect(() => {
    if (firstError) document.getElementById(firstError)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [firstError, state]);

  const provinces = useMemo(() => {
    const own = options.provinces.filter((p) => p.regionId === d.regionId);
    return own.length ? own : options.provinces;
  }, [options.provinces, d.regionId]);
  const groups = groupByService(d.lines).sort((x, y) => SERVICE_ORDER[x.serviceType] - SERVICE_ORDER[y.serviceType]);
  const missing = SERVICE_TYPES.filter((s) => !groups.some((g) => g.serviceType === s.value));
  const addTable = (t: ConnectionLineDraft["serviceType"]) => set({ lines: [...d.lines, emptyConnectionLine(t)] });

  const onQuickCreated = (c: { id: string; companyName: string }) => {
    setCustomers((cs) => [...cs.filter((x) => x.id !== c.id), c].sort((a, b) => a.companyName.localeCompare(b.companyName, "th")));
    set({ customerId: c.id, companyName: c.companyName, ...followSigner("companySignerDivision", d.companyName, c.companyName) });
    setQuickOpen(false);
  };

  const doReopen = async () => {
    const r = await reopenConnection(id!, reason);
    setNote(r.message ?? null);
    if (!r.message) setReopening(false);
  };
  const doDelete = async () => {
    const r = await deleteConnection(id!);
    if (r?.message) setNote(r.message);
  };

  const detailsGrid = (
      <div className="grid gap-4 rounded-xl border border-divider bg-brand-purple-soft/25 p-4 sm:grid-cols-6">
        <Field id="regionId" label="การไฟฟ้าส่วนภูมิภาค เขต" required error={errors.regionId} className="sm:col-span-2">
          <FormSelect id="regionId" value={d.regionId} aria-invalid={!!errors.regionId} onChange={(e) => set({ regionId: e.target.value, provinceName: "" })} className={field}>
            <option value="">เลือกเขต</option>
            {options.regions.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code}
              </option>
            ))}
          </FormSelect>
        </Field>
        <Field id="provinceName" label="จังหวัด" error={errors.provinceName} className="sm:col-span-2">
          <FormSelect id="provinceName" value={d.provinceName} aria-invalid={!!errors.provinceName} onChange={(e) => set({ provinceName: e.target.value })} className={field}>
            <option value="">เลือกจังหวัด</option>
            {provinces.map((p) => (
              <option key={p.name} value={p.name}>
                {p.name}
              </option>
            ))}
          </FormSelect>
        </Field>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <span id="lbl-visit" className="text-sm font-medium">
            เข้าพื้นที่ของ กฟภ. วันที่
          </span>
          <DatePicker value={d.visitDate} onChange={(v) => set({ visitDate: v })} labelledBy="lbl-visit" disabled={readOnly} />
          {errors.visitDate && (
            <p id="visitDate" className="text-sm text-danger">
              {errors.visitDate}
            </p>
          )}
        </div>
        <Field
          id="companyName"
          label="ตัวแทน บริษัท"
          required
          error={errors.companyName}
          className="sm:col-span-3"
          hint={readOnly ? undefined : "พิมพ์ชื่อเพื่อค้นหาบริษัทในระบบ หรือเลือก “+ เพิ่มบริษัทใหม่”"}
        >
          <CustomerCombobox
            id="companyName"
            customers={customers}
            value={d.customerId}
            invalid={!!errors.companyName}
            onChange={(customerId) => {
              const c = customers.find((x) => x.id === customerId);
              set({ customerId, companyName: c?.companyName ?? "", ...followSigner("companySignerDivision", d.companyName, c?.companyName ?? "") });
            }}
            onCreate={(name) => {
              setQuickName(name);
              setQuickOpen(true);
            }}
          />
        </Field>
        <Field id="repName" label="ผู้แทนบริษัท" error={errors.repName} className="sm:col-span-2">
          <input id="repName" value={d.repName} aria-invalid={!!errors.repName} onChange={(e) => set({ repName: e.target.value, ...followSigner("companySignerName", d.repName, e.target.value) })} className={field} />
        </Field>
        <Field id="repPhone" label="โทร" error={errors.repPhone} className="sm:col-span-1">
          <input id="repPhone" value={d.repPhone} inputMode="tel" onChange={(e) => set({ repPhone: e.target.value })} className={field} />
        </Field>
      </div>
  );

  const filesBlock = filesPanel ? (
    <section aria-labelledby="h6" className="flex flex-col gap-4">
      <div>
        <h3 id="h6" className={heading}>
          ไฟล์แนบเพิ่มเติม
        </h3>
        <p className="mt-1 text-sm text-ink-muted">แนบรายงาน (report) หรือเอกสารประกอบอื่น ๆ ได้ — เห็นตัวอย่างไฟล์ได้จากรายการด้านล่าง</p>
      </div>
      {filesPanel}
    </section>
  ) : null;

  return (
    <form action={run} className="mx-auto flex max-w-[920px] flex-col gap-5" noValidate>
      <input type="hidden" name="payload" value={JSON.stringify(d)} />

      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge status={status} />
        {sentAt && <span className="text-sm text-ink-muted">ส่งให้ กบท. เมื่อ {new Date(sentAt).toLocaleDateString("th-TH", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Bangkok" })}</span>}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {id && !dirty && !fileMode && <FileMenu href={`/api/connections/${id}/export`} label="ส่งออก" icon="download" />}
          {id && dirty && !readOnly && !fileMode && <span className="text-sm text-ink-muted">บันทึกร่างก่อน จึงจะส่งออกได้</span>}
          {!readOnly && (
            <>
              <button type="submit" name="intent" value="draft" disabled={pending || (!!id && !dirty)} className={buttonVariants({ size: "lg" })}>
                {pending ? "กำลังบันทึก…" : "บันทึกร่าง"}
              </button>
              <button type="submit" name="intent" value="send" disabled={pending} className={buttonVariants({ size: "lg", className: "bg-svc-sub text-white hover:bg-svc-sub/90" })}>
                <Send aria-hidden="true" /> ส่งให้ กบท.
              </button>
            </>
          )}
          {canManage && status === "SENT" && (
            <button type="button" onClick={() => setReopening((v) => !v)} className={buttonVariants({ variant: "outline", size: "lg" })}>
              <Undo2 aria-hidden="true" /> ย้อนกลับเป็นร่าง
            </button>
          )}
          {canMakeQuotation && status === "SENT" && (
            <Link href={`/quotations/new?from=${id}`} className={buttonVariants({ size: "lg" })}>
              <Plus aria-hidden="true" /> สร้างใบเสนอค่าบริการ
            </Link>
          )}
          {status === "QUOTED" && quotationId && (
            <Link href={`/quotations/${quotationId}`} className={buttonVariants({ variant: "outline", size: "lg" })}>
              ดูใบเสนอที่จัดทำแล้ว
            </Link>
          )}
        </div>
      </div>

      {reopening && (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-brand-gold/50 bg-brand-gold/10 p-4">
          <Field id="reopen-reason" label="เหตุผลที่ถอนกลับเป็นร่าง" className="min-w-64 flex-1">
            <input id="reopen-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={field} placeholder="เช่น บริษัทขอแก้จำนวน core" />
          </Field>
          <button type="button" onClick={doReopen} className={buttonVariants({ size: "lg" })}>
            ยืนยันถอนกลับ
          </button>
        </div>
      )}
      <FormMessage message={state.message ?? note ?? undefined} />

      {fileMode ? (
        <div className="flex flex-col gap-5">
          <FilePreviews files={files} />
          <div className="rounded-2xl border border-divider bg-surface p-5 sm:p-6">
            <h3 className={heading}>รายละเอียดเพิ่มเติม</h3>
            {readOnly ? (
              <dl className="mt-4 grid gap-x-6 gap-y-3 text-[15px] sm:grid-cols-2">
                {[
                  ["เขต", options.regions.find((r) => r.id === d.regionId)?.code ?? ""],
                  ["จังหวัด", d.provinceName],
                  ["บริษัท", d.companyName],
                  ["ผู้แทนบริษัท", d.repName],
                  ["โทร", d.repPhone],
                  ["เข้าพื้นที่วันที่", d.visitDate ? fmtSheetDate(d.visitDate) : ""],
                ].map(([k, v]) => (
                  <div key={k} className="flex gap-2">
                    <dt className="shrink-0 text-ink-muted">{k}</dt>
                    <dd className="font-medium text-primary">{v || "—"}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <>
                <p className="mt-1 mb-4 text-sm text-ink-muted">กรอกได้ตามต้องการ — ส่งให้ กบท. ได้เลยโดยไม่ต้องกรอกรายการบริการ (ไฟล์ที่แนบคือตัวเอกสาร)</p>
                <fieldset className="m-0 min-w-0 border-0 p-0">{detailsGrid}</fieldset>
                <Link href={`/connections/${id}?view=form`} className="mt-4 inline-block text-sm font-medium text-primary underline underline-offset-4">
                  กรอกรายการบริการในระบบแทน
                </Link>
              </>
            )}
          </div>
          {filesBlock}
        </div>
      ) : status !== "DRAFT" ? (
        <div className="flex flex-col gap-5">
          <SentSheet d={d} regionCode={options.regions.find((r) => r.id === d.regionId)?.code ?? ""} groups={groups} peaSignatureUrl={peaSignatureUrl} companySignatureUrl={companySignatureUrl} />
          {filesBlock}
        </div>
      ) : (
      <fieldset disabled={readOnly} className="m-0 min-w-0 border-0 p-0">
        <div className="rounded-2xl border border-divider bg-surface p-5 sm:p-9">
          <div className="mb-6 flex flex-wrap items-start gap-4">
            <div className="min-w-0 flex-1 basis-72 text-center sm:pl-[200px]">
              <h2 className="text-[22px] font-bold text-primary">แบบฟอร์มยืนยันการเชื่อมต่อระบบสื่อสารของ กฟภ.</h2>
            </div>
            <div className="flex w-[200px] flex-col gap-1">
              <span id="lbl-prepared" className="text-sm font-medium">
                วันที่จัดทำ
              </span>
              <DatePicker value={d.preparedDate} onChange={(v) => set({ preparedDate: v })} labelledBy="lbl-prepared" disabled={readOnly} />
              {errors.preparedDate && (
                <p id="preparedDate" className="text-sm text-danger">
                  {errors.preparedDate}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-col gap-8">
            <section aria-labelledby="h1" className="flex flex-col gap-4">
              <div>
                <h3 id="h1" className={heading}>
                  ข้อมูลการเข้าตรวจสอบ
                </h3>
                <p className="mt-1 text-sm text-ink-muted">กรอกช่องด้านล่าง — ข้อความในเอกสารจะเรียงให้อัตโนมัติ</p>
              </div>
              {detailsGrid}
            </section>

            <p className="rounded-xl border border-divider bg-surface px-5 py-4 text-[15px] leading-8 [text-indent:2rem]" aria-label="ข้อความในเอกสาร">
              {introParts({
                regionCode: options.regions.find((r) => r.id === d.regionId)?.code ?? "",
                provinceName: d.provinceName,
                siteName: d.siteName,
                companyName: d.companyName,
                repName: d.repName,
                repPhone: d.repPhone,
                visitDate: d.visitDate || null,
              }).map((p, i) =>
                p.fill ? (
                  <span key={i} className="font-medium text-primary underline decoration-primary/40 underline-offset-4">
                    {p.text}
                  </span>
                ) : p.blank ? (
                  <span key={i} className="text-ink-subtle">
                    {p.text}
                  </span>
                ) : (
                  <span key={i}>{p.text}</span>
                ),
              )}
            </p>

            <section aria-labelledby="h4" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <h3 id="h4" className={heading}>
                  รายการใช้บริการ
                </h3>
              </div>
              {groups.map((g, gi) => (
                <ServiceTable
                  key={g.serviceType}
                  no={gi + 1}
                  serviceType={g.serviceType}
                  items={g.items}
                  errors={errors}
                  readOnly={readOnly}
                  registry={options}
                  onChange={setLine}
                  onAdd={() => set({ lines: [...d.lines, { ...emptyConnectionLine(g.serviceType), cableType: g.items[0]?.line.cableType ?? emptyConnectionLine(g.serviceType).cableType }] })}
                  onRemove={(i) => set({ lines: d.lines.filter((_, k) => k !== i) })}
                  onRemoveTable={() => {
                    const filled = g.items.some(({ line }) => [line.origin, line.destination, line.quantity, line.identifiers].some((x) => x.trim()));
                    if (!filled || window.confirm(`ลบตาราง ${SERVICE_TITLE[g.serviceType]} และรายการในตารางนี้?`)) set({ lines: d.lines.filter((l) => l.serviceType !== g.serviceType) });
                  }}
                />
              ))}
              {(groups.length === 0 || (!readOnly && missing.length > 0)) && (
                <div id="lines" className={cn("rounded-xl border border-dashed px-5 py-4", errors.lines ? "border-danger bg-danger/5" : "border-input")}>
                  <p className="mb-3 text-sm text-ink-muted">{readOnly ? "ไม่มีรายการ" : groups.length === 0 ? "เลือกบริการที่บริษัทใช้ — เพิ่มได้ทีละประเภท" : "เพิ่มรายการใช้บริการประเภทอื่น"}</p>
                  {!readOnly && (
                    <div className="flex flex-wrap gap-2">
                      {missing.map((s) => (
                        <button key={s.value} type="button" onClick={() => addTable(s.value)} className={cn("inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-medium text-ink outline-none focus-visible:ring-2 focus-visible:ring-ring", SERVICE_TINT[s.value])}>
                          <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", SERVICE_DOT[s.value])} />
                          {SERVICE_TITLE[s.value]}
                        </button>
                      ))}
                    </div>
                  )}
                  {errors.lines && <p className="mt-3 text-sm text-danger">{errors.lines}</p>}
                </div>
              )}
            </section>

            <label id="certified" className={cn("flex items-start gap-3 rounded-xl border px-4 py-3.5 text-[15px]", errors.certified ? "border-danger bg-danger/5" : "border-divider bg-brand-purple-soft/40")}>
              <input type="checkbox" checked={d.certified} onChange={(e) => set({ certified: e.target.checked })} className="mt-1 size-4 accent-[var(--fd-primary,#1f2a5c)]" />
              <span>
                ข้าพเจ้าขอรับรองการใช้บริการดังกล่าว
                {errors.certified && <span className="mt-0.5 block text-sm text-danger">{errors.certified}</span>}
              </span>
            </label>

            <section aria-labelledby="h5" className="flex flex-col gap-4">
              <h3 id="h5" className={heading}>
                ผู้ยืนยันข้อมูล
              </h3>
              <div className="grid gap-5 md:grid-cols-2">
                {(
                  [
                    { who: "ฝั่ง กฟภ.", name: "peaSignerName", pos: "peaSignerPosition", div: "peaSignerDivision", divLabel: "ชื่อกอง", date: "peaSignDate", sig: "peaSignature", saved: peaSignatureUrl },
                    { who: "ฝั่งบริษัท", name: "companySignerName", pos: "companySignerPosition", div: "companySignerDivision", divLabel: "ชื่อบริษัท", date: "companySignDate", sig: "companySignature", saved: companySignatureUrl },
                  ] as const
                ).map((s) => (
                  <div key={s.sig} id={s.sig} className="flex flex-col gap-3 rounded-xl border border-divider p-4">
                    <SignatureField label={`ลงชื่อ — ผู้ยืนยันข้อมูล ${s.who}`} savedUrl={s.saved} value={d[s.sig]} onChange={(v) => set({ [s.sig]: v })} disabled={readOnly} error={errors[s.sig]} />
                    <Field id={s.name} label="ชื่อ-สกุล">
                      <input id={s.name} value={d[s.name]} onChange={(e) => set({ [s.name]: e.target.value })} className={field} />
                    </Field>
                    <Field id={s.pos} label="ตำแหน่ง">
                      <input id={s.pos} value={d[s.pos]} onChange={(e) => set({ [s.pos]: e.target.value })} className={field} />
                    </Field>
                    <Field id={s.div} label={s.divLabel}>
                      <input id={s.div} value={d[s.div]} onChange={(e) => set({ [s.div]: e.target.value })} className={field} />
                    </Field>
                    <div className="flex flex-col gap-1.5">
                      <span id={`lbl-${s.date}`} className="text-sm font-medium">
                        วันที่ลงนาม
                      </span>
                      <DatePicker value={d[s.date]} onChange={(v) => set({ [s.date]: v })} labelledBy={`lbl-${s.date}`} disabled={readOnly} />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {filesBlock}
          </div>
        </div>
      </fieldset>
      )}

      {id && status === "DRAFT" && canManage && (
        <div className="flex items-center justify-end gap-2 text-sm">
          {confirmDelete ? (
            <>
              <span className="inline-flex items-center gap-1.5 text-danger">
                <TriangleAlert className="size-4" aria-hidden="true" /> ลบร่างนี้ถาวร?
              </span>
              <button type="button" onClick={doDelete} className={buttonVariants({ variant: "destructive", size: "sm" })}>
                ลบ
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                ไม่ลบ
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmDelete(true)} className={buttonVariants({ variant: "destructive", size: "sm" })}>
              ลบร่างนี้
            </button>
          )}
        </div>
      )}
      <QuickCustomerSheet open={quickOpen} initialName={quickName} customers={customers} locations={options.locations} onClose={() => setQuickOpen(false)} onCreated={onQuickCreated} />
      <p className="sr-only" aria-live="polite">
        {pending ? "กำลังบันทึก" : ""}
      </p>
      {status === "QUOTED" && (
        <p className="flex items-center gap-1.5 text-sm text-ink-muted">
          <Check className="size-4" aria-hidden="true" /> จัดทำใบเสนอจากใบนี้แล้ว
        </p>
      )}
    </form>
  );
}
