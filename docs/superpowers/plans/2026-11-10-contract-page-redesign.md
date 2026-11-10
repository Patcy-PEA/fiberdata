# หน้าสัญญาแบบเรียบง่าย — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 7-tab contract detail page with a simple page — PDF on the left, service tables grouped by type on the right, a one-line version dropdown — and add file upload/view to contracts and to the create/revise forms.

**Architecture:** File bytes go through a small `FileStorage` interface (local folder now, S3 later), served only by permission-checked route handlers. Everything the page shows is derived by pure functions in `src/lib/contracts/view.ts` (effective version, service grouping, diff vs previous), so the page components stay thin. Writes go through `auditedTransaction`, reusing the existing `save.ts`.

**Tech Stack:** Next.js 16 App Router (cacheComponents), TypeScript, Tailwind 4, shadcn base-nova (Base UI `render` prop), Prisma 7 + PostgreSQL, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-10-contract-page-redesign-design.md`

## Global Constraints

- UI Thai; font Anuphan; colors only from tokens in `docs/DESIGN.md` / `src/app/globals.css`.
- Font sizes only 12/14/16/18/24/32/38 (`text-xs` `text-sm` `text-base` `text-lg` `text-2xl` `text-[32px]` `text-[38px]`) — no `text-[13px]` etc.
- Money: `formatBaht(v)` + " บาท" or " บาท/เดือน", always `tabular-nums`; never ฿, M, K. Summary-card values ≥ 1,000,000 use `fmtShortTh` (`src/lib/dashboard/format.ts`).
- Dates: `formatDmyBE` (`src/lib/format.ts`) → `dd/mm/yyyy` พ.ศ.
- Money is Decimal (`D`, `sum`, `Money` from `@/lib/billing`), never float arithmetic.
- Every write inside `auditedTransaction` (`@/lib/audit`), using the `tx` it passes; create rows one at a time (no nested create) so each row is audited.
- Contract edits are new revisions only — never update an existing `ContractRevision`/`RevisionPhase`/`ServiceLineItem`.
- Upload/delete files, create/revise contracts: role `KBT` only (`getCurrentUser()` in `@/lib/auth`). Everyone may view/download.
- Reading the DB in a page: `await connection()` inside a `<Suspense>` child.
- Dropdowns: `DropdownMenu modal={false}`, fixed width. Primary buttons: `buttonVariants({ size: "lg" })` (gold).
- Do not edit `src/components/dashboard`, `src/lib/dashboard`, `src/components/customers`, `src/app/(app)/customers` — import only.
- Work in `D:\Fiberdata` on `main`; commit only files you changed, one commit per task. Commit trailer: `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Checks before each commit: `npx tsc --noEmit`, `npx eslint src`, `npx vitest run` all clean.

## Review Focus

1. **Contract with no revisions or a revision with no phases** — page renders header + "ยังไม่มีรายการบริการ" empty state, no crash. (Task 3 test `pickView returns empty view`, Task 4 manual check.)
2. **`?rev=` / `?phase=` pointing at something that doesn't exist** — silently falls back to the effective version/phase. (Task 3 test `pickView falls back on unknown rev/phase`.)
3. **Bad uploads** — non-PDF/image type, > 25 MB, empty file, filename with `../` or Thai characters: rejected with a Thai message, or stored under a generated key that never contains the user filename. (Task 1 tests `storage rejects unsafe keys`; Task 2 test `validateUpload`.)
4. **Document row exists but its file is missing from storage** — `/api/documents/[id]` returns 404 and the viewer shows "ไม่พบไฟล์" instead of a broken frame. (Task 1 route test via integration test in Task 2.)
5. **Non-KBT calling upload/delete actions directly** — returns the no-permission message, nothing written. (Task 2 test `upload actions reject non-KBT` — tests the role guard function.)

---

## File Structure

| File | Responsibility |
|---|---|
| `src/lib/files/storage.ts` (new) | `FileStorage` interface, local-folder implementation, `getStorage()`, key generation/validation |
| `src/lib/files/storage.test.ts` (new) | storage round-trip + key safety |
| `src/app/api/documents/[id]/route.ts` (new) | GET: stream a Document's file (inline or `?download=1`) |
| `src/app/api/uploads/[key]/route.ts` (new) | GET: stream a pending upload (KBT only) for the form preview |
| `src/lib/documents/upload.ts` (new) | `validateUpload`, `DOC_KINDS`, upload limits (pure) |
| `src/lib/documents/save.ts` (new) | `createDocumentTx`, `deleteDocumentTx` (tx-level) |
| `src/lib/documents/orphans.ts` + `scripts/cleanup-uploads.ts` (new) | find/delete stored files no Document references, older than 1 day |
| `src/app/(app)/contracts/document-actions.ts` (new) | server actions `uploadPending`, `attachDocument`, `deleteDocument` |
| `src/lib/contracts/view.ts` (new) | pure: effective version, view picking, service grouping, diff vs previous, service links |
| `src/lib/contracts/load-detail.ts` (modify) | add per-line core info + document mime/size |
| `src/components/contracts/detail/*` (rewrite) | header, version picker, change summary, service tables, file viewer, audit panel |
| `src/app/(app)/contracts/[id]/page.tsx` (rewrite) | compose the new page |
| `src/components/contracts/form/*`, `src/lib/contracts/save.ts`, `validate.ts`, `actions.ts` (modify) | PDF-beside-form, attachment saved with the revision, lines grouped by type |

---

### Task 1: File storage + serving routes

**Files:**
- Create: `src/lib/files/storage.ts`, `src/lib/files/storage.test.ts`, `src/app/api/documents/[id]/route.ts`, `src/app/api/uploads/[key]/route.ts`
- Modify: `.gitignore` (add `/storage/` and `/.superpowers/`)

**Interfaces:**
- Produces:
  - `type StoredFile = { data: Uint8Array; mimeType: string }`
  - `interface FileStorage { put(key: string, data: Uint8Array, mimeType: string): Promise<void>; get(key: string): Promise<StoredFile | null>; delete(key: string): Promise<void>; list(): Promise<{ key: string; modifiedAt: Date }[]> }`
  - `localFileStorage(rootDir: string): FileStorage` — stores `<root>/<key>` plus `<root>/<key>.mime` sidecar (or a single JSON index — implementer's choice)
  - `getStorage(): FileStorage` — root from `process.env.FILE_STORAGE_DIR ?? path.join(process.cwd(), "storage", "files")`
  - `newFileKey(ext: string): string` → `"<yyyy>/<mm>/<cuid-or-randomUUID>.<ext>"`; `assertSafeKey(key: string): void` throws on `..`, absolute paths, backslashes, anything outside `[a-z0-9/._-]`
  - `contentDisposition(fileName: string, download: boolean): string` — RFC 5987 (`filename*=UTF-8''…`) so Thai names work

- [ ] **Step 1: Write failing tests** in `storage.test.ts` (use `fs.mkdtemp(os.tmpdir())`):
  - `round trip`: put `Uint8Array([1,2,3])` as `application/pdf` → get returns same bytes and mime; delete → get returns `null`; `list()` contains then lacks the key.
  - `storage rejects unsafe keys`: `put("../x.pdf")`, `put("/etc/x")`, `put("a\\b.pdf")`, `get("2026/11/../../x")` all throw.
  - `newFileKey("pdf")` matches `/^\d{4}\/\d{2}\/[a-z0-9-]+\.pdf$/`.
  - `contentDisposition("สัญญา บ.2-2569.pdf", true)` starts with `attachment;` and contains `filename*=UTF-8''%E0%B8%AA`.
- [ ] **Step 2: Run** `npx vitest run src/lib/files` → FAIL (module missing).
- [ ] **Step 3: Implement** `storage.ts` with `node:fs/promises`; `assertSafeKey` called in every method.
- [ ] **Step 4: Run** `npx vitest run src/lib/files` → PASS.
- [ ] **Step 5: Route handlers.**
  - `GET /api/documents/[id]`: `await connection()` not needed (route handler); load `Document` by id → 404 JSON `{message:"ไม่พบเอกสาร"}` if no row; `getStorage().get(fileKey)` → 404 `{message:"ไม่พบไฟล์"}` if null; else `new Response(data, { headers: { "content-type": mimeType, "content-disposition": contentDisposition(fileName, searchParams.has("download")), "cache-control": "private, max-age=0" } })`.
  - `GET /api/uploads/[...key]` (catch-all because keys contain `/`): `getCurrentUser()` role must be `KBT` else 403; `assertSafeKey`; serve inline. (Use folder `src/app/api/uploads/[...key]/route.ts`.)
- [ ] **Step 6: Run checks** (tsc, eslint, vitest) → clean.
- [ ] **Step 7: Commit** `feat(files): ที่เก็บไฟล์ (โฟลเดอร์บนเซิร์ฟเวอร์) + route เปิดดู/ดาวน์โหลดเอกสาร`

---

### Task 2: Upload / attach / delete documents

**Files:**
- Create: `src/lib/documents/guard.ts`, `src/lib/documents/guard.test.ts`, `src/lib/documents/upload.ts`, `src/lib/documents/upload.test.ts`, `src/lib/documents/save.ts`, `src/lib/documents/save.int.test.ts`, `src/lib/documents/orphans.ts`, `src/lib/documents/orphans.test.ts`, `scripts/cleanup-uploads.ts`, `src/app/(app)/contracts/document-actions.ts`
- Modify: `package.json` (script `"files:cleanup": "tsx scripts/cleanup-uploads.ts"`), `src/lib/contracts/labels.ts` only if a label is missing

**Interfaces:**
- Consumes: Task 1 `getStorage`, `newFileKey`, `assertSafeKey`.
- Produces:
  - `MAX_UPLOAD_BYTES = 25 * 1024 * 1024`; `ACCEPTED_TYPES = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" }`
  - `validateUpload(f: { name: string; type: string; size: number }): { ok: true; ext: string } | { ok: false; message: string }` — messages: empty → `"ไฟล์ว่างเปล่า"`, too big → `"ไฟล์ใหญ่เกิน 25 MB"`, type → `"รองรับเฉพาะไฟล์ PDF, JPG, PNG"`
  - `type PendingUpload = { key: string; fileName: string; mimeType: string; sizeBytes: number }`
  - `type DocumentInput = PendingUpload & { kind: DocumentKind; annexNo: number | null; title: string | null; contractId: string; revisionId: string | null; uploadedBy: string }`
  - `createDocumentTx(tx: TX, d: DocumentInput): Promise<{ id: string }>` — checks revision belongs to contract; `ANNEX` requires `annexNo` 1–8
  - `deleteDocumentTx(tx: TX, id: string): Promise<{ fileKey: string } | null>` — deletes the row; caller deletes the file **after** the transaction commits
  - `orphanKeys(stored: { key: string; modifiedAt: Date }[], referenced: Set<string>, now: Date): string[]` — keys not referenced and older than 24 h
  - Server actions (all return `DocFormState = { ok?: boolean; message?: string; upload?: PendingUpload }`):
    - `uploadPending(_prev, fd: FormData)` — field `file`; KBT only; validate; `put(newFileKey(ext))`; return `upload`
    - `attachDocument(contractId: string, _prev, fd)` — fields `file`, `kind`, `annexNo`, `revisionId` (empty = whole contract), `title`; stores file then `createDocumentTx` in `auditedTransaction({ reason: "แนบเอกสาร" })`; on tx failure delete the stored file; `refresh()`
    - `deleteDocument(documentId: string)` — KBT only; `auditedTransaction({ reason: "ลบเอกสาร" })` → then `getStorage().delete(fileKey)`; `refresh()`
  - `requireKbt(reason?: string): Promise<AuditActor | null>` in `src/lib/documents/guard.ts` (used by all three actions) so it can be unit-tested with a mocked `getCurrentUser`

- [ ] **Step 1: Write failing tests**
  - `upload.test.ts` — `validateUpload`: `{name:"a.pdf",type:"application/pdf",size:10}` ok ext `pdf`; size 0 → `"ไฟล์ว่างเปล่า"`; size `25*1024*1024+1` → `"ไฟล์ใหญ่เกิน 25 MB"`; `{type:"application/zip"}` → type message; name `"../../x.pdf"` with pdf type → ok (name never used for the key).
  - `orphans.test.ts` — referenced key never returned; unreferenced 2-day-old returned; unreferenced 1-hour-old not returned.
  - `guard.test.ts` — `vi.mock("@/lib/auth")` returning role `TECH` → `requireKbt()` is `null`; `KBT` → actor with `actor: "demo-kbt"`. (Review Focus 5.)
  - `save.int.test.ts` (rollback pattern from `src/lib/contracts/save.int.test.ts`, `describe.skipIf(!reachable)`): create a Document for the first contract → row exists with `revisionId`; audit log grew by ≥ 1; `ANNEX` without `annexNo` throws; revisionId of another contract throws; `deleteDocumentTx` returns its `fileKey` and the row is gone; everything rolled back. Separate test (committed data, cleaned up in `finally` via `auditedTransaction` + `deleteDocumentTx`): a Document whose `fileKey` is not in storage → `GET` from `@/app/api/documents/[id]/route` returns 404 (Review Focus 4).
- [ ] **Step 2: Run** `npx vitest run src/lib/documents` → FAIL.
- [ ] **Step 3: Implement** the modules above.
- [ ] **Step 4: Run** `npx vitest run src/lib/documents` → PASS.
- [ ] **Step 5: Implement** `scripts/cleanup-uploads.ts` (list storage, referenced = all `Document.fileKey`, delete `orphanKeys(...)`, print count) and the package script.
- [ ] **Step 6: Checks** → clean. **Commit** `feat(documents): อัปโหลด/แนบ/ลบเอกสารสัญญา + ล้างไฟล์ที่ไม่ได้ใช้`

---

### Task 3: View model (pure)

**Files:**
- Create: `src/lib/contracts/view.ts`, `src/lib/contracts/view.test.ts`
- Modify: `src/lib/contracts/load-detail.ts` — `LineItemRow` gains `cores: { numbered: number[]; pending: number }` (from that line's `coreAssignments`: numbered = sorted coreNumbers, pending = count with `coreNumber == null`); `DocumentRow` gains `mimeType: string | null`, `sizeBytes: number | null`, `revisionId: string | null`

**Interfaces:**
- Consumes: `RevisionRow`, `PhaseRow`, `LineItemRow`, `DocumentRow` from `load-detail.ts`; `buildTimeline` from `@/lib/billing`; `SERVICE_ORDER`, `SERVICE_TYPE_LABEL` from `labels.ts`.
- Produces:
  - `type VersionState = "EFFECTIVE" | "NOT_STARTED" | "ENDED"`
  - `effectiveVersion(revisions: RevisionRow[], today: string): { revisionNo: number; state: VersionState; startsOn: string | null } | null` — the revision whose `buildTimeline` segment covers `today`; if none, highest revisionNo with `NOT_STARTED` (its first start > today, `startsOn` = that date) or `ENDED`; `null` if no revisions. Wrap `buildTimeline` in try/catch → fall back to highest revisionNo, `ENDED`.
  - `pickView(revisions: RevisionRow[], today: string, q: { rev?: string; phase?: string }): { revision: RevisionRow | null; phase: PhaseRow | null; isEffective: boolean; effective: ReturnType<typeof effectiveVersion> }` — unknown `rev`/`phase` → fallback; default phase = the one covering today, else first not-yet-started, else last.
  - `type ServiceGroupKind = "ROUTE" | "WAVELENGTH" | "BANDWIDTH" | "SITE" | "CONDUIT"` (DARK_FIBER/OPGW/SUBMARINE → ROUTE)
  - `type ServiceRow = { line: LineItemRow; isNew: boolean; href: string }`
  - `type ServiceGroup = { no: number; serviceType: ServiceType; kind: ServiceGroupKind; label: string; rateLabel: string | null; rows: ServiceRow[]; maintenance: string | null; subtotal: string }`
  - `groupServices(phase: PhaseRow, previous: PhaseRow | null, contractId: string): { groups: ServiceGroup[]; total: string }`
    - one group per serviceType present, ordered by `SERVICE_ORDER`, `no` = 1..n
    - `rateLabel`: if all rows in the group share one rate → `"1,100 บาท/core/km/เดือน"` (DF/OPGW/SUB), `"850 บาท/ความยาวคลื่น/km/เดือน"`, `"4,115 บาท/วงจร/2 Mbps/เดือน"`, `"10,000 บาท/สถานที่/เดือน"`, `"9,385 บาท/ท่อย่อย/km/เดือน"`; numbers via `formatBaht` without decimals when integral (`1,100` not `1,100.00`); mixed rates → `null`
    - `maintenance`: only on the DARK_FIBER group: `phase.monthlyTotal − Σ all lines` when > 0, as `toFixed(2)`; else `null`
    - `subtotal` = Σ group lines + maintenance; `total` = `phase.monthlyTotal`
  - `previousPhase(revisions: RevisionRow[], revisionNo: number, phaseNo: number): PhaseRow | null` — phase k>1 → phase k−1 same revision; phase 1 → last phase of the next-lower revision present; revision 0 phase 1 → null
  - `lineKey(l: LineItemRow): string` = `serviceType|fiberSegmentId ?? origin|destination` (trimmed, lower-cased)
  - `changeSummary(cur: PhaseRow, prev: PhaseRow | null): { added: { serviceType: ServiceType; count: number }[]; removed: { serviceType: ServiceType; count: number }[]; monthly: { from: string; to: string } | null } | null` (null when `prev` is null)
  - `serviceHref(l: LineItemRow, contractId: string): string` — Fiber types with segment → `/fiber/${fiberSegmentId}`; Fiber types without → `/fiber?q=${encodeURIComponent(origin)}`; BANDWIDTH → `/bandwidth?contract=${contractId}`; SITE → `/sites?q=${encodeURIComponent(origin)}`; CONDUIT → `/ducts?contract=${contractId}`

- [ ] **Step 1: Write failing tests** in `view.test.ts` with hand-built `RevisionRow` fixtures (helper `rev(no, type, phases)`, `phase(no, start, end, total, lines)`, `ln(type, origin, dest, qty, km, rate, amount, extra?)`):
  - `effectiveVersion`: บ.23/2567-like rev 2 with phases 2025-02-19..2026-09-30 and 2026-10-01..2028-12-31, today `2026-11-10` → `{revisionNo:2,state:"EFFECTIVE"}`; single rev starting `2027-01-01` → `NOT_STARTED`, `startsOn:"2027-01-01"`; ended at `2025-12-31` → `ENDED`; `[]` → `null`; rev 0 dated 2025-10-01..2028-12-31 + rev 1 starting 2027-01-01, today 2026-11-10 → rev 0 `EFFECTIVE`.
  - `pickView falls back on unknown rev/phase`: `{rev:"9", phase:"7"}` → effective revision, phase covering today.
  - `pickView returns empty view`: `[]` → `{revision:null, phase:null}`.
  - `groupServices` with the sample-contract phase (monthlyTotal `49716.00`; DF line 2 core 5.23 km rate 1100 amount `11506.00`; 4 × BW 2 Mbps `4115.00`; SITE 1 `10000.00`) → 3 groups `["DARK_FIBER","BANDWIDTH","SITE"]` with `no` 1,2,3; DF `maintenance` `"11750.00"`, `subtotal` `"23256.00"`, `rateLabel` `"1,100 บาท/core/km/เดือน"`; BW `subtotal` `"16460.00"`, `rateLabel` `"4,115 บาท/วงจร/2 Mbps/เดือน"`; SITE `rateLabel` `"10,000 บาท/สถานที่/เดือน"`; `total` `"49716.00"`.
  - บ.2/2569 phase (94,219.80, Σlines = total) → DF `maintenance` null.
  - mixed DF rates → `rateLabel` null.
  - `isNew`: prev phase lacks route `ศรีราชา → เกาะสีชัง` → that row `isNew` true, others false; `prev` null → all false.
  - `changeSummary`: +3 SUBMARINE, monthly `{from:"1197499.80", to:"1602449.80"}`; removing a SITE line shows in `removed`.
  - `previousPhase`: (rev 2, phase 2) → rev 2 phase 1; (rev 2, phase 1) with revs [0,2] present → rev 0 last phase; (0,1) → null.
  - `serviceHref`: the five cases above, Thai origin URL-encoded.
- [ ] **Step 2: Run** `npx vitest run src/lib/contracts/view.test.ts` → FAIL.
- [ ] **Step 3: Implement** `view.ts` and the `load-detail.ts` additions.
- [ ] **Step 4: Run** → PASS; full checks clean.
- [ ] **Step 5: Commit** `feat(contracts): view model หน้าสัญญา (ฉบับที่มีผล, ตารางบริการแยกประเภท, เทียบครั้งก่อน)`

---

### Task 4: New contract detail page

**Files:**
- Create: `src/components/contracts/detail/contract-header.tsx`, `version-picker.tsx` (client), `change-summary.tsx`, `service-tables.tsx`, `file-viewer.tsx` (client), `upload-document.tsx` (client), `audit-panel.tsx` (client, uses `Sheet`)
- Rewrite: `src/app/(app)/contracts/[id]/page.tsx`, `src/components/contracts/skeleton.tsx` (`ContractDetailSkeleton` to match new layout)
- Delete: `src/components/contracts/detail/tabs.tsx`, `services.tsx`, `revisions.tsx`, `schedule.tsx`, `overview.tsx`; from `records.tsx` keep only `History` (move into `audit-panel.tsx`) then delete the file. Keep `bits.tsx`. Delete `src/lib/contracts/detail.ts` + its test only if nothing imports them after this task (`grep`).

**Interfaces:**
- Consumes: Task 3 `pickView`, `groupServices`, `previousPhase`, `changeSummary`; Task 2 `attachDocument`, `deleteDocument`; Task 1 `/api/documents/[id]`.
- Produces (props):
  - `ContractHeader({ c: ContractDetail })` — no. ตัวใหญ่, company link → `/customers/{id}`, status badge (`DisplayStatusBadge`), region badges, term `formatDmyBE(start) – formatDmyBE(end)` + `· ต่ออายุครั้งละ n ปี`; right: label `"ค่าบริการปัจจุบัน"`, `c.monthlyTotal` via `fmtShortTh` split (value 24px + unit `บาท/เดือน` 14px), line `"ไม่รวม VAT · หลักประกัน {e-LG} {formatBaht} บาท"`
  - `VersionPicker({ contractId, revisions: {revisionNo, revisionType, signedDate, monthly: string}[], selected: number, effective: {revisionNo, state, startsOn}, canAdd: boolean })` — layout per spec §2: label `"ฉบับที่ดู"`, trigger `"ครั้งที่ n · {ประเภทย่อ} [ป้ายสถานะ] ▾"` (`ต้นฉบับ` for 0; ป้าย: `มีผลอยู่` green / `ยังไม่มีผล · เริ่ม dd/mm/yyyy` / `สิ้นสุดแล้ว` grey), `DropdownMenu modal={false}` width 360px listing newest first (ครั้ง · ป้ายประเภท · วันที่ · `formatBaht(monthly)`), button `"‹ ครั้งก่อน"` (disabled at 0), text `"ทั้งหมด N ฉบับ"`, gold link `"+ เพิ่มการแก้ไข"` → `/contracts/{id}/revise` when `canAdd`. Navigation = `router.replace` with `?rev=n` (drop `phase`), `scroll:false`. When `selected !== effective.revisionNo`: container `bg-brand-gold/10 border-brand-gold`, text `"ไม่ใช่ฉบับที่มีผลอยู่"`, button `"กลับไปฉบับปัจจุบัน"` → removes `rev`.
  - `ChangeSummary({ s: ReturnType<typeof changeSummary>, prevLabel: string, phases: PhaseRow[], selectedPhase: number })` — `"เปลี่ยนจาก{prevLabel}"` + `"+ Submarine 3 เส้นทาง"` / `"− สถานที่ 1 รายการ"` + `"ค่าบริการ 1,197,499.80 → 1,602,449.80 บาท/เดือน"`; phase switcher (links `?rev=&phase=`) shown when `phases.length > 1`, label `"ระยะที่ k · dd/mm/yy–dd/mm/yy"`
  - `ServiceTables({ groups, total, title })` — one card per group per spec "ตารางบริการ"; header circle color: ROUTE/WAVELENGTH `bg-svc-df`, BANDWIDTH `bg-svc-bw`, SITE `bg-svc-site`, CONDUIT `bg-svc-duct`; maintenance row label `"ค่าบำรุงรักษา"`; row `isNew` → `bg-success/5` + pill `"ใหม่"`; under route name: `core 4, 11` (numbered) and gold pill `"รอระบุ core n"` (pending > 0); footer bar `bg-primary text-white`: `"รวมค่าบริการทั้งสิ้น · {title}"` + total `บาท/เดือน`
  - `FileViewer({ docs: DocumentRow[], contractId, selectedRevisionId, canEdit })` — chip per document: those with `revisionId === selectedRevisionId` first, then contract-level (`revisionId null`); label `DOCUMENT_KIND_LABEL` (+ annexNo) or title; PDF in `<iframe src="/api/documents/{id}#view=FitH" title={fileName}>` height 640px on xl, sticky `top-6`; images via `<img>`; toolbar: ดาวน์โหลด (`?download=1`), เปิดเต็มจอ (new tab), ลบ (KBT, confirm popover like `CancelButton`'s). Empty: `"ยังไม่มีไฟล์ของฉบับนี้"` + upload button for KBT. Before rendering the iframe, `fetch(url, { method: "HEAD" })`; 404 → show `"ไม่พบไฟล์ — อาจถูกย้ายหรือลบ"` (Review Focus 4).
  - `UploadDocument({ contractId, revisions, defaultRevisionId })` — Popover form: file, ประเภท (select of `DOCUMENT_KIND_LABEL`), เลขผนวก (when ANNEX, 1–8), ผูกกับ (ทั้งสัญญา / ครั้งที่ n), ชื่อเรื่อง; `useActionState(attachDocument.bind(null, contractId))`
  - `AuditPanel({ rows: HistoryRow[] })` — text link `"ประวัติการแก้ไขข้อมูล ({n})"` at page bottom opening a right `Sheet` 440px with the existing `History` list
- Page layout: Back link `"สัญญาทั้งหมด"`; `PageHeader title={contractNo}`; `ContractHeader`; `VersionPicker`; `ChangeSummary` (if any); grid `xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]` — left `FileViewer`, right `ServiceTables`; below: `AuditPanel`. Narrow screens: file viewer first, iframe height 420px. Empty phase → `"ยังไม่มีรายการบริการในฉบับนี้"`.

- [ ] **Step 1: Build the components and page** as specified.
- [ ] **Step 2: Checks** (tsc, eslint, vitest) → clean.
- [ ] **Step 3: Browser verification** (`preview_start fiberdata-dev` or `fiberdata-attach`, viewport 1440×900 and mobile):
  - `/contracts/<บ.2/2569 id>`: 3 groups, DF rate label `1,100 บาท/core/km/เดือน`, total `94,219.80`, picker shows `ต้นฉบับ · มีผลอยู่`, no "ครั้งก่อน" enabled.
  - `/contracts/<บ.23/2567 id>`: picker `ครั้งที่ 2`, phase switcher with 2 phases, phase 2 default, 3 Submarine rows marked `ใหม่` vs phase 1.
  - `/contracts/<บ.7/2561 id>?rev=0`: yellow "ไม่ใช่ฉบับที่มีผลอยู่" + back button works; `?rev=99` falls back.
  - Upload a small sample PDF (create one in the scratchpad; title it `ตัวอย่าง`) → appears and renders; download works with Thai filename; delete removes it. Leave no test documents behind.
  - No console errors; screenshot each state.
- [ ] **Step 4: Commit** `feat(contracts): หน้ารายละเอียดสัญญาแบบใหม่ — ไฟล์ + ตารางบริการแยกประเภท + เลือกฉบับ`

---

### Task 5: Forms — PDF beside form, attachment saved with the revision, lines grouped by type

**Files:**
- Modify: `src/components/contracts/form/contract-form.tsx`, `line-editor.tsx`; `src/lib/contracts/validate.ts` (types only); `src/lib/contracts/save.ts`; `src/app/(app)/contracts/actions.ts`; `src/lib/contracts/save.int.test.ts`
- Create: `src/components/contracts/form/pdf-pane.tsx` (client)

**Interfaces:**
- Consumes: Task 2 `uploadPending`, `PendingUpload`, `createDocumentTx`; Task 1 `/api/uploads/[...key]`.
- Produces:
  - `type AttachmentDraft = PendingUpload & { kind: DocumentKind; annexNo: string; title: string }` (in `validate.ts`); payload adds optional `attachment: AttachmentDraft | null`
  - `createContractTx(tx, h, rev, today, attachment?: DocumentInputBase | null)` and `reviseContractTx(tx, id, rev, today, attachment?)` — when present, call `createDocumentTx` with the new `contractId` + `revisionId` inside the same tx; `assertSafeKey(attachment.key)` and verify the key exists in storage before the tx (else error `{ attachment: "ไม่พบไฟล์ที่อัปโหลด กรุณาอัปโหลดใหม่" }`)
  - `PdfPane({ value: AttachmentDraft | null, onChange })` — empty state: dashed drop area `"อัปโหลดไฟล์สัญญา (PDF) เพื่อเปิดดูขณะกรอก — ไม่บังคับ"`; uploading via `uploadPending`; then iframe `/api/uploads/{key}` + selects ประเภท / เลขผนวก / ชื่อเรื่อง + "เปลี่ยนไฟล์". Default kind: `CONTRACT` for ORIGINAL and AMENDMENT, `LETTER` for ATTACHMENT_CHANGE.
- Layout: grid `xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]` — left `PdfPane` (sticky), right the existing form sections + summary card (summary moves under the phases, keep `xl:sticky` off).
- Lines grouped by type inside each phase: render sections in `SERVICE_ORDER` for types present, each with heading = service label + rate hint and its `LineEditor`s; a row of buttons `"+ Dark Fiber"`, `"+ Bandwidth"`, `"+ สถานที่"`, `"+ อื่น ๆ"` (adds `emptyLine(type)`; "อื่น ๆ" adds untyped). Line order saved = grouped order (renumber `lineNo` in that order) — implement by sorting `phase.lines` by `SERVICE_ORDER` (stable) before submit.

- [ ] **Step 1: Extend the integration test** `save.int.test.ts`: put a small file in storage under `newFileKey("pdf")`, pass `attachment` to `createContractTx` → a `Document` with `revisionId` of revision 0 and `kind` `CONTRACT` exists in the tx; a revise with a missing key returns `{ errors: { attachment: … } }`; delete the stored file in `finally`.
- [ ] **Step 2: Run** `npx vitest run src/lib/contracts/save.int.test.ts` → FAIL.
- [ ] **Step 3: Implement** save/actions changes → test PASS.
- [ ] **Step 4: Implement** `PdfPane` + form layout + grouped line sections.
- [ ] **Step 5: Checks** → clean. **Browser:** `/contracts/new` upload sample PDF → shows beside form; submit with missing fields shows errors and the PDF stays; `/contracts/<บ.2/2569>/revise` shows lines grouped DF → BW → สถานที่ with totals unchanged (94,219.80). Do not save test contracts.
- [ ] **Step 6: Commit** `feat(contracts): ฟอร์มสัญญามี PDF ข้าง ๆ แนบไฟล์พร้อมบันทึก และจัดรายการตามประเภทบริการ`

---

### Task 6: Final verification

- [ ] **Step 1:** `npx tsc --noEmit`, `npx eslint src`, `npx vitest run` → all clean; paste the summary lines.
- [ ] **Step 2:** `grep -rn "text-\[1[0-35-79]px\]\|text-\[2[0-35-9]px\]\|฿" src/components/contracts src/app/\(app\)/contracts` → no matches.
- [ ] **Step 3:** Run `npm run files:cleanup` once → prints a count, no errors.
- [ ] **Step 4:** Screenshots at 1440×900 and mobile of: บ.2/2569, บ.23/2567 (phase 2, "ใหม่"), บ.7/2561 viewing `ต้นฉบับ` (yellow state), `/contracts/new` with PDF pane. Report to the user with the screenshots.
