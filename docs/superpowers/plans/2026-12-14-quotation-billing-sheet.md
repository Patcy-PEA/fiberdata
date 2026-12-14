# ตารางคำนวณค่าบริการ — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ปุ่ม "เพิ่มตารางคำนวณค่าบริการ" ในหน้าใบเสนอ → หน้ากรอกเดือนเริ่มเรียกเก็บ แสดงตารางรายเดือน + สรุปข้อ 1–5 และส่งออก PDF / Excel

**Architecture:** ฟังก์ชันคำนวณบริสุทธิ์เดียว `buildBillingSheet(SheetInput)` ใช้ซ้ำทั้งหน้าจอ (client คำนวณสด) PDF และ Excel; ข้อมูลเข้าดึงจากใบเสนอ + สัญญาเดิม (`loadQuotation`, `loadBaseContract`) ไม่เก็บซ้ำ; เก็บเฉพาะ 2 เดือนที่ผู้ใช้กรอกไว้ที่ `Quotation`

**Tech Stack:** Next.js 16 App Router, Prisma 7 + PostgreSQL, `lib/billing` (Decimal), pdfmake (TH Sarabun), `exceljs` (เพิ่มใหม่), vitest

**Spec:** `docs/superpowers/specs/2026-12-14-quotation-billing-sheet-design.md` (อ่านคู่กัน — สูตรและตัวเลข golden อยู่ที่นั่น)

## Global Constraints

- เงินเป็น `Decimal` (`D`, `round2` จาก `@/lib/billing`) ห้าม float; หน่วยบาท ไม่รวม VAT
- ปีในตารางและเอกสารส่งออกเป็น **ค.ศ.** เช่น "23 มี.ค. 2026"; UI ภาษาไทย; ฟอนต์/สีตาม `docs/DESIGN.md`
- ปัดเศษ: prorate ทีละประเภทบริการ (`prorate()`), หลักประกัน `guaranteeAmount` (10% ปัดขึ้นเป็นบาท)
- แก้ข้อมูลทุกครั้งใน `auditedTransaction` (audit ผ่าน Prisma extension อัตโนมัติ); บันทึกได้เฉพาะ role `KBT`, ดู/ส่งออกได้ทุก role
- ไฟล์ในเครื่องเป็น CRLF: แก้ไฟล์ที่มีอยู่ด้วย Edit tool (ไม่ rewrite ทั้งไฟล์); ห้าม commit ไฟล์ `backups/*.sql`
- ฟังก์ชันคำนวณต้องมี unit test; migration ใหม่ → ถามผู้ใช้เรื่อง `npm run db:export` หลังเสร็จ
- ทำงานบน branch `feat/quotation-billing-sheet` (มีอยู่แล้ว มี commit design doc) เปิด PR เมื่อเสร็จ; อัปเดต `docs/PLAN.md` (หัวข้อ L17 ก่อน "## ข้อควรรู้") และ `AGENTS.md` "Agent notes"

## Review Focus

- เดือนเริ่มเรียกเก็บ = เดือนแรกของสัญญา → ยอดเดือน B = ยอด prorate เดือนแรกเท่านั้น (ไม่มีเดือนก่อนหน้า) — test ใน Task 1
- เดือนสิ้นสุดไม่เต็มเดือน และ ก.พ. ปีอธิกวาร (29 วัน) — Task 1
- ยอดเดือนแรกติดลบ → "ยกเว้น" 0 และยกยอดหักลบเดือนถัดไปหลายเดือน — Task 1
- ใบเสนอไม่มีวันเริ่ม/วันสิ้นสุด หรือเดือนที่บันทึกไว้หลุดช่วงหลังแก้ใบเสนอ → เตือน ไม่ส่งออก ไม่ crash — Task 1 (ผลลัพธ์ `ok:false`) + Task 3
- ใบเสนอหลายระยะอัตราต่างกัน และ `monthlyTotal` ≠ ผลรวมรายการ (คอลัมน์ปรับ) — Task 1
- ชื่อบริษัท/ไฟล์ภาษาไทยในชื่อไฟล์ดาวน์โหลด — Task 4 (ใช้ `contentDisposition` เดิม)

---

### Task 1: ฟังก์ชันคำนวณ `buildBillingSheet` + unit test

**Files:**
- Create: `src/lib/quotations/billing-sheet.ts` (ไม่ import `server-only`/`db` — ใช้ฝั่ง client ได้)
- Test: `src/lib/quotations/billing-sheet.test.ts`

**Interfaces:**
- Consumes: `lib/billing` — `D`, `Money`, `sum`, `prorate`, `guaranteeAmount`, `buildTimeline`, `monthlySchedule`, `RateSegment`, `RevisionInput`, `ISODate`, `YearMonth`, `addDays`, `daysInMonth`, `firstDayOf`, `lastDayOf`, `monthsBetween`, `nextMonth`, `yearMonthOf`
- Produces:
  ```ts
  export type SheetInput = {
    revisionType: "ORIGINAL" | "AMENDMENT" | "ATTACHMENT_CHANGE";
    /** ระยะของเอกสารนี้ (ตามลำดับ) — byService = ผลรวม monthlyAmount ของรายการในระยะ แยกตาม serviceType */
    phases: { start: ISODate | null; end: ISODate | null; monthlyTotal: string; byService: Record<string, string> }[];
    fallbackEnd: ISODate | null;                 // วันสิ้นสุดของระยะสุดท้ายที่ว่าง (contractEnd หรือ base.endDate)
    baseRevisions: RevisionInput[] | null;       // ฉบับก่อนหน้าของสัญญาเดิม (ไม่ใช่ ORIGINAL)
    billingStart: YearMonth | null;              // B
    paidThrough: YearMonth | null;               // P (null = B − 1 เดือน)
  };
  export type SheetColumn = { key: string; label: string };            // key = serviceType | "ADJUST"
  export type SheetRow = { month: YearMonth; from: ISODate; to: ISODate; days: number; daysInMonth: number;
    amounts: Record<string, string>; charge: string; paid: string | null; due: string | null;
    note: "EXEMPT" | "OFFSET" | null };
  export type SheetSummary = { start: ISODate; end: ISODate; durationText: string; monthlyTotal: string;
    percent: Record<string, string>; contractTotal: string; guarantee: string;
    firstDueMonth: YearMonth | null; firstDue: string | null; nextMonth: YearMonth | null; normalMonthly: string };
  export type SheetResult = { ok: true; columns: SheetColumn[]; rows: SheetRow[]; summary: SheetSummary; warnings: string[] } | { ok: false; reason: string };
  export function buildBillingSheet(input: SheetInput): SheetResult;
  export const fmtSheetDate = (iso: ISODate) => string;   // "23 มี.ค. 2026"
  export const fmtSheetMonth = (ym: YearMonth) => string; // "ม.ค. 2027"
  export const SERVICE_LABEL: Record<string, string>;     // DARK_FIBER→"Dark Fiber", BANDWIDTH→"Bandwidth", SITE→"สถานที่", ADJUST→"ปรับตามเกณฑ์ขั้นต่ำ" (+ ประเภทอื่นตาม `ServiceType` ใน lib/billing/rules.ts)
  ```

- [ ] **Step 1: Write the failing tests** in `billing-sheet.test.ts` (ค่า golden จากตัวอย่างจริง ดู spec หัวข้อ "การทดสอบ"):
  - `สัญญาใหม่: แถวแรก 23–31 มี.ค. 2026` → days 9, amounts DARK_FIBER `7179.68`, BANDWIDTH `1194.68`, SITE `5806.45`, charge `14180.81`, due `null`
  - `สัญญาใหม่: เดือน B (ม.ค. 2027) due = 502630.81` และเดือน ก.พ. 2027 due `48845.00`; `contractTotal` `2212205.81`; `guarantee` `221221.00`; `durationText` `3 ปี 9 เดือน 9 วัน`; `percent` ของ DARK_FIBER `50.63`
  - `แก้ไข: ชำระไว้` ใช้ `baseRevisions` (เดิมคงที่ 32,345 ตลอดช่วง) → แถวแรก paid `9390.48`, เดือนถัดไปถึง P paid `32345.00`, เดือน B due `74689.68`, เดือนหลัง B due `36460.00`, `contractTotal` `1651285.16`, `guarantee` `165129.00`
  - `ยกเว้น: ติดลบ` — เดิม 50,000/เดือน ใหม่ 30,000 ชำระเดิม 3 เดือน (B=เดือนที่ 3) → เดือน B `due "0.00"` note `EXEMPT`; เดือนถัดไปสองเดือน due `0.00` note `OFFSET`; เดือนที่สามหลัง B due `30000.00` note null
  - `B = เดือนแรกของสัญญา` → due ของแถวแรก = charge ของแถวแรก
  - `เดือนสิ้นสุดไม่เต็มเดือน` และ `ก.พ. 29 วัน (2028)` → days/daysInMonth ถูก
  - `หลายระยะ + ปรับ`: ระยะ 1 monthlyTotal 100 (byService รวม 90), ระยะ 2 ... → มีคอลัมน์ `ADJUST` และผลรวมคอลัมน์ทุกเดือน = ยอดตามระยะ
  - `ok:false`: phase ไม่มี start; ระยะสุดท้ายไม่มี end และไม่มี `fallbackEnd`; `billingStart` null; B นอกช่วง; `paidThrough >= billingStart` (เฉพาะแก้ไข)
- [ ] **Step 2: Run** `npx vitest run src/lib/quotations/billing-sheet.test.ts` — Expected: FAIL (module not found)
- [ ] **Step 3: Implement `buildBillingSheet`** ตามสูตรใน spec: สร้างคอลัมน์ต่อ serviceType (เรียงตามลำดับที่พบ) + `ADJUST` เมื่อ `monthlyTotal − Σ byService ≠ 0` ในระยะใดระยะหนึ่ง; ต่อคอลัมน์สร้าง `RateSegment[]` จากระยะ (end ว่าง → `fallbackEnd`) แล้ว `monthlySchedule`; `charge(m)` = Σ คอลัมน์; `paid(m)` = จำนวนเงินของเดือน m ใน `monthlySchedule(buildTimeline(baseRevisions).segments)` เฉพาะเดือน `start..P` (เฉพาะ `revisionType !== "ORIGINAL"`); due ตามสูตร carry ใน spec ข้อ 2; ถ้าเดือนใดมีส่วนของฉบับเดิมที่ไม่มีใน timeline ให้ถือ paid = 0; `durationText` นับ [start, end+1 วัน) เป็น ปี/เดือน/วัน; `fmtSheet*` ใช้ตัวย่อเดือนไทย + ปี ค.ศ.
- [ ] **Step 4: Run** the test file — Expected: all PASS; also `npm run typecheck` ผ่าน
- [ ] **Step 5: Commit** — `feat(quotations): ฟังก์ชันคำนวณตารางค่าบริการ + test`

---

### Task 2: Schema 2 คอลัมน์ + ตัวโหลดข้อมูล + action บันทึก

**Files:**
- Modify: `prisma/schema.prisma` (model `Quotation`: `billingStartMonth DateTime? @db.Date`, `paidThroughMonth DateTime? @db.Date` พร้อมคอมเมนต์ภาษาไทย), สร้าง migration ใหม่ `npx prisma migrate dev --name quotation_billing_sheet`
- Create: `src/lib/quotations/load-sheet.ts` (`import "server-only"`)
- Modify: `src/app/(app)/quotations/actions.ts` (เพิ่ม action)
- Test: `src/lib/quotations/save.int.test.ts` (เพิ่มเคสตามรูปแบบเดิม — รันเมื่อมี DB ทดสอบ; ถ้าไม่มี ให้ typecheck + ตรวจในเบราว์เซอร์แทนและบอกในรายงาน)

**Interfaces:**
- Consumes: `loadQuotation(id)`, `loadBaseContract(id)` (ได้ `revisions`, `endDate`), `kbtActor`, `auditedTransaction`
- Produces:
  ```ts
  export type SheetPageData = { quotationId: string; companyName: string; contractNo: string | null; revisionType: RevisionType; letterNo: string | null; input: SheetInput; canEdit: boolean };
  export async function loadSheetData(id: string): Promise<SheetPageData | null>;   // input.billingStart/paidThrough = ค่าที่เก็บไว้ (YYYY-MM) หรือ null
  export async function saveBillingMonths(id: string, v: { billingStart: string | null; paidThrough: string | null }): Promise<{ message?: string }>;
  ```

- [ ] **Step 1: Edit schema + migrate** (migration มีแค่ `ALTER TABLE … ADD COLUMN` nullable 2 คอลัมน์ ตรวจไฟล์ SQL ที่สร้าง); `npx prisma generate`
- [ ] **Step 2: Implement `loadSheetData`** — `phases[].byService` = ผลรวม `monthlyAmount` ของรายการต่อ `serviceType` (ใช้ `manualAmount` ถ้ามีเหมือนที่ `document.ts` ใช้ — อ่านวิธีคิดยอดแถวจาก `buildQuotationDoc` แล้วใช้ค่าเดียวกัน), `fallbackEnd` = `base?.endDate ?? q.contractEnd`, `baseRevisions` = `base.revisions` เมื่อ `revisionType !== "ORIGINAL"`; `canEdit` = role `KBT`
- [ ] **Step 3: Implement `saveBillingMonths`** — `kbtActor("บันทึกเดือนเริ่มเรียกเก็บ")`; validate รูปแบบ `YYYY-MM` หรือ null; เก็บเป็นวันที่ 1 ของเดือน; `auditedTransaction(actor, tx => tx.quotation.update(...))`; `revalidatePath` หน้ารายละเอียดและ `/calc`; คืน `{message}` เมื่อไม่ใช่ KBT/ไม่พบใบ
- [ ] **Step 4: Add int test** — KBT บันทึกแล้วอ่านกลับได้ค่าเดิม และมีแถว audit ของฟิลด์ที่เปลี่ยน; role อื่นถูกปฏิเสธ
- [ ] **Step 5: Run** `npm run typecheck && npx eslint src/lib/quotations "src/app/(app)/quotations"` — Expected: ไม่มี error; **Commit** — `feat(quotations): เก็บเดือนเริ่มเรียกเก็บ + ตัวโหลดข้อมูลตาราง`

---

### Task 3: หน้า `/quotations/[id]/calc` + ปุ่มในหน้ารายละเอียด

**Files:**
- Create: `src/app/(app)/quotations/[id]/calc/page.tsx`, `src/components/quotations/billing-sheet-view.tsx` (client — ฟอร์มเดือน + สรุป + ตาราง + ปุ่มส่งออก)
- Modify: `src/app/(app)/quotations/[id]/page.tsx` (ปุ่มข้าง `DownloadMenu`: "เพิ่มตารางคำนวณค่าบริการ" / "ตารางคำนวณค่าบริการ" เมื่อ `billingStartMonth` มีค่า; ซ่อนเมื่อไม่มีสิทธิ์ดู ไม่เกี่ยวกับ role)

**Interfaces:**
- Consumes: `loadSheetData`, `saveBillingMonths`, `buildBillingSheet`, `fmtSheetDate`, `fmtSheetMonth`, `SERVICE_LABEL`, `formatBaht`
- Produces: ลิงก์ส่งออก `/api/quotations/{id}/calc?format=pdf|xlsx` (route สร้างใน Task 4–5)

- [ ] **Step 1: Server page** — `loadSheetData` (404 → `notFound()`), ส่ง `SheetPageData` ให้ `BillingSheetView`; หัวหน้า: ชื่อบริษัท, เลขสัญญา/ประเภทเอกสาร, ลิงก์กลับใบเสนอ
- [ ] **Step 2: `BillingSheetView`** — state `billingStart`/`paidThrough` (`<input type="month">`; `paidThrough` แสดงเฉพาะ `revisionType !== "ORIGINAL"`; ค่าตั้งต้น B = เดือนที่เก็บไว้ ถ้าไม่มีให้ว่างและบอก "เลือกเดือนที่คาดว่าจะเริ่มเรียกเก็บ"); เรียก `buildBillingSheet` สดทุกครั้งที่เปลี่ยน; `ok:false` → กล่องข้อความ `reason` (+ลิงก์แก้ไขใบเสนอ) และปิดปุ่มส่งออก; สรุปข้อ 1–5 ตามตัวอย่าง; ตาราง (คอลัมน์ตาม `columns`, แถว note EXEMPT แสดง "ยกเว้น", OFFSET แสดง "หักลบยอดชำระเกิน"); หมายเหตุหลักประกันคิดเฉพาะฉบับนี้; ปุ่ม "บันทึก" (เฉพาะ `canEdit`) เรียก `saveBillingMonths`; ปุ่มส่งออก PDF/Excel เป็นลิงก์ `<a href>` (เปิดได้เมื่อบันทึกค่าเดือนแล้วและไม่มีการแก้ค้าง); ใช้ token สีเดิม ไม่เพิ่มสีใหม่
- [ ] **Step 3: ปุ่มในหน้ารายละเอียด** — ใช้ปุ่มสไตล์เดียวกับปุ่มข้างเคียง
- [ ] **Step 4: Verify ในเบราว์เซอร์** (เซิร์ฟเวอร์ชั่วคราวพอร์ต 3001 จาก worktree นี้ แล้วปิดเฉพาะ process ที่เปิดเอง): เปิดใบเสนอจริงที่มีวันเริ่ม/สิ้นสุด → เลือกเดือน → ตัวเลขเทียบ test; ใบที่ไม่มีวันที่ → ข้อความเตือน; `npm run typecheck && npx eslint …`
- [ ] **Step 5: Commit** — `feat(quotations): หน้าตารางคำนวณค่าบริการ + ปุ่มในหน้ารายละเอียด`

---

### Task 4: ส่งออก PDF + route

**Files:**
- Create: `src/lib/quotations/billing-sheet-pdf.ts` (`import "server-only"`), `src/app/api/quotations/[id]/calc/route.ts`
- Test: `src/lib/quotations/billing-sheet-export.test.ts` (ตรวจว่า buffer ขึ้นต้น `%PDF`, ไม่ throw ทั้งสัญญาใหม่/แก้ไข/ยกเว้น)

**Interfaces:**
- Consumes: `SheetResult`/`SheetPageData`, ฟอนต์/การตั้งค่า pdfmake เดิมใน `lib/quotations/pdf.ts` (ใช้ซ้ำ `FONT_DIR` เดียวกัน — แยกค่าคงที่เป็น helper ร่วมถ้าจำเป็น แต่ห้ามแก้พฤติกรรมของ `quotationPdf`)
- Produces: `export function billingSheetPdf(meta: { companyName: string; docLabel: string }, sheet: Extract<SheetResult, { ok: true }>): Promise<Buffer>`; `GET /api/quotations/:id/calc?format=pdf|xlsx` (ทุก role; 404 ไม่พบ; 400 เมื่อยังไม่ได้เลือกเดือนหรือ `ok:false`)

- [ ] **Step 1: Failing test** — สร้าง `SheetResult` จากข้อมูล golden แล้วเรียก `billingSheetPdf` คาดว่าได้ Buffer ยาว > 0 ขึ้นต้นด้วย `%PDF`
- [ ] **Step 2: Run** — Expected: FAIL (module not found)
- [ ] **Step 3: Implement `billingSheetPdf`** — หน้า 1 ตารางรายเดือน (หัวคอลัมน์ตามตัวอย่าง: วันเริ่มต้น | วันสิ้นสุด | จำนวนวัน | จำนวนวันในเดือน | คอลัมน์บริการ | ชำระไว้ (เฉพาะแก้ไข) | ที่ต้องชำระ; ตัวเลข `formatBaht` ชิดขวา แถวแรกไฮไลต์วันเริ่ม); หน้า 2 สรุป: ชื่อบริษัท, ช่วงสัญญา, ค่าบริการรายเดือนรวม + % + ยอดต่อประเภท, ค่าบริการทั้งสัญญา, หลักประกัน 10%, "ส่วนที่ต้องชำระในเดือน X" และข้อ 1–5 ตามตัวอย่าง; ตารางยาวให้ pdfmake ตัดหน้าเอง (`headerRows: 1`, `dontBreakRows: true`)
- [ ] **Step 4: Route** — `getCurrentUser()`; `loadSheetData`; สร้าง sheet; `format=pdf` → `billingSheetPdf`; ชื่อไฟล์ `ตารางคำนวณค่าบริการ {companyName}.{ext}` ผ่าน `contentDisposition(name, true)` ตามแบบ route export เดิม; (รับเฉพาะ `format=pdf` ก่อน; `format=xlsx` ตอบ 400 จน Task 5 เพิ่มเข้ามา)
- [ ] **Step 5: Run** test ไฟล์ + `npm run typecheck`; เปิด `/api/quotations/{id}/calc?format=pdf` ด้วย curl ได้ 200 และไฟล์เปิดได้ (แปลงหน้าเป็นภาพตรวจตา 1 หน้า); **Commit** — `feat(quotations): ส่งออกตารางคำนวณเป็น PDF`

---

### Task 5: ส่งออก Excel (.xlsx) แบบสูตร

**Files:**
- Modify: `package.json` / lockfile (`npm install exceljs`), `src/app/api/quotations/[id]/calc/route.ts` (เปิด `format=xlsx`)
- Create: `src/lib/quotations/billing-sheet-xlsx.ts` (`import "server-only"`)
- Test: เพิ่มเคสใน `billing-sheet-export.test.ts`

**Interfaces:**
- Consumes: `SheetResult`, `SheetInput` (`billingStart`, `paidThrough`)
- Produces: `export function billingSheetXlsx(meta: { companyName: string; docLabel: string; isAmendment: boolean }, sheet: Extract<SheetResult, { ok: true }>, months: { billingStart: YearMonth; paidThrough: YearMonth | null }): Promise<Buffer>`

- [ ] **Step 1: Failing test** — อ่าน Buffer กลับด้วย `exceljs` แล้วตรวจ: (ก) มีเซลล์ป้อน B และ P (ค่าตามที่ส่ง), (ข) เซลล์ "ที่ต้องชำระ" ของแถวเดือน B เป็น **สูตร** (`cell.formula` ไม่ว่าง) และของแถวก่อน B ว่าง, (ค) ผลรวมทั้งสัญญาเท่า `contractTotal`
- [ ] **Step 2: Run** — Expected: FAIL
- [ ] **Step 3: Implement `billingSheetXlsx`** — ชีตเดียว: ส่วนหัว (ชื่อบริษัท, เอกสาร, เซลล์ป้อน B/P เป็นวันที่ 1 ของเดือน), ตารางรายเดือน (วัน/จำนวนวัน/ยอดต่อประเภทเป็นค่า; `ชำระไว้` เป็นค่า), คอลัมน์ "ที่ต้องชำระ" เป็นสูตรอ้างอิง B/P/ยอดยกไป ให้ผลเท่ากับ `due` ของ `buildBillingSheet` (ยอดยกไปหักลบทำด้วยคอลัมน์ช่วย "ยกไป" ที่ซ่อนได้); ผลรวม/สรุป/หลักประกัน (`ROUNDUP(total*10%,0)`) เป็นสูตร; รูปแบบตัวเลข `#,##0.00`; ฟอนต์ TH Sarabun New ถ้ามีในเครื่อง ไม่ฝังไฟล์
- [ ] **Step 4: เปิด route** `format=xlsx` (Content-Type `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`); ตรวจ: ดาวน์โหลดแล้วเปิดด้วย LibreOffice แปลงเป็น PDF/CSV เทียบตัวเลขเดือน B กับหน้าจอ (ถ้าไม่มี LibreOffice ให้เทียบจากการคำนวณสูตรใน test และบอกในรายงานว่าไม่ได้เปิดใน Excel จริง)
- [ ] **Step 5: Run** test + typecheck + eslint; **Commit** — `feat(quotations): ส่งออกตารางคำนวณเป็น Excel (สูตร)`

---

### Task 6: เอกสาร, ตรวจรวม, PR

**Files:**
- Modify: `docs/PLAN.md` (หัวข้อ L17 ก่อน "## ข้อควรรู้" — สถานะ branch/PR/ที่ทำ/ที่ยังไม่ได้ตรวจ), `AGENTS.md` ("Agent notes": ข้อควรระวัง CRLF, ไฟล์ใหม่, คำเตือนหลักประกัน 2 แบบ, ต้อง `npm install` ที่ `D:\Fiberdata-live` หลัง pull เพราะเพิ่ม `exceljs` + `prisma migrate deploy`/`db:export`)

- [ ] **Step 1: Run ทั้งชุด** `npm run typecheck`, `npx eslint src`, `npx vitest run src/lib/quotations src/lib/billing` — Expected: ผ่านทั้งหมด
- [ ] **Step 2: ตรวจตัวเลขกับตัวอย่างจริง** (ใบเสนอทดสอบหรือข้อมูลที่ตั้งให้ตรงตัวอย่างระยอง 1/5) เทียบ PDF/Excel/หน้าจอ — บันทึกผลใน PLAN.md; ปิด process dev ที่เปิดเอง
- [ ] **Step 3: เขียนเอกสาร** PLAN.md/AGENTS.md; **Commit** — `docs: ตารางคำนวณค่าบริการ (PLAN L17 + agent notes)`
- [ ] **Step 4: Push + เปิด PR** `feat/quotation-billing-sheet` → `main` (ชื่อ/รายละเอียดภาษาไทย บอกว่ามี migration และ dependency ใหม่; ใส่ท้าย PR ตามที่ระบบกำหนด); ผูก PR กับเซสชันด้วยเครื่องมือ ccd_pr; **ถามผู้ใช้** เรื่อง `npm run db:export` หลังเพิ่ม migration (ห้าม commit dump)
