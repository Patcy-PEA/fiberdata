# กรอกรายการบริการแบบตารางตามสัญญา — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the per-line service editor in the contract create/revise form with contract-style tables per service section, auto-create missing fiber routes without duplicates, support a sharing group with a per-row "ใช้ร่วม" tick, and let users add a new counterparty from the form without losing what they typed.

**Architecture:** The form keeps its flat `LineDraft[]` per phase (the payload and `save.ts` stay the same shape); "sections" are the lines grouped by `serviceType` in first-appearance order. Pure functions in `src/lib/contracts/{validate,routes}.ts` do pricing, sharing and route matching so client and server agree; `save.ts` resolves/creates `FiberSegment`s and writes the new `RevisionSharePartner` rows inside the existing `auditedTransaction`.

**Tech Stack:** Next.js 16 App Router (cacheComponents), TypeScript, Tailwind 4, Base UI 1.9 (`@base-ui/react` Combobox), Prisma 7 + PostgreSQL, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-11-service-entry-redesign-design.md`

## Global Constraints

- UI Thai; colors only from tokens (`docs/DESIGN.md`, `src/app/globals.css`); font sizes only 12/14/16/18/24/32/38; money `formatBaht(v)` + "บาท"/"บาท/เดือน" + `tabular-nums`; no ฿.
- Money is Decimal (`D`, `sum`, `round2` from `@/lib/billing`) — never float arithmetic.
- Every DB write inside `auditedTransaction` using its `tx`, one `create` per row (no nested create). Contract edits = new revision only.
- KBT-only for writes (`getCurrentUser()` role `"KBT"`).
- Do not edit `src/components/dashboard`, `src/lib/dashboard`, `src/components/customers`, `src/app/(app)/customers` (import is fine). `src/lib/customers/delete.ts` may get the two lines Task 2 specifies, nothing else.
- Shared amount = `round2(fullAmount ÷ n)` where `n = 1 + sharedWith.length`; stored `shareRatio = (1/n)` to 6 dp. Never multiply by 0.333333.
- A typed monthly amount ("ยอดกำหนดเอง") is final (post-split): not divided again, no "÷ n" label.
- Work in `D:\Fiberdata` on `main`, commit only your files, one commit per task, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Before each commit: `npx tsc --noEmit`, `npx eslint src`, `npx vitest run` clean (PostgreSQL must be up — integration tests must run, not skip).

## Review Focus

1. **The same new route typed in two rows of one contract (or once A→B and once B→A)** → exactly one new `FiberSegment`. (Task 2 int test `one segment for repeated new route`.)
2. **Point names that differ only by spaces/case from an existing segment** (`"สถานีไฟฟ้า  จุน "` vs `"สถานีไฟฟ้าจุน"` is NOT equal, but `"ODF  Outdoor"` vs `"odf outdoor"` IS) → matched, no new segment. (Task 1 test `normNode`.)
3. **"ใช้ร่วม" ticked with no sharing group, or the group contains the contract's own customer** → field errors, nothing saved. (Task 1 `parseRevision` test + Task 2 int test.)
4. **Fiber row missing destination or km** → row error on that field; Bandwidth row with no destination saves. (Task 1 test.)
5. **Quick-add counterparty with a tax id that already exists** → error in the sheet, contract form state untouched. (Task 3 test of `quickCreateCustomer`.)

---

## File Structure

| File | Responsibility |
|---|---|
| `src/lib/contracts/routes.ts` (new) + test | `normNode`, `routeKey`, `cableAccepts`, `findSegment`, `similarCompanyName` (pure) |
| `src/lib/contracts/validate.ts` (modify) + test | `LineDraft.shared`, `RevisionDraft.sharedWith`, shared pricing, fiber destination rule, `orderLinesBySection` |
| `prisma/schema.prisma` + migration | `RevisionSharePartner` |
| `src/lib/contracts/save.ts` (modify) + int test | resolve/create segments, write partners, partner validation |
| `src/lib/contracts/load-form.ts`, `draft.ts`, `load-detail.ts` (modify) | points list, prefill `shared`/`sharedWith`, detail `sharedWith` |
| `src/lib/customers/delete.ts` (2 lines) | delete partner rows when a customer or its contracts are deleted |
| `src/app/(app)/contracts/customer-actions.ts` (new) + `src/lib/contracts/quick-customer.ts` (new) + test | quick-add counterparty |
| `src/components/contracts/form/quick-customer-sheet.tsx`, `partner-picker.tsx` (new), `customer-combobox.tsx` (modify) | quick-add UI, sharing group picker |
| `src/components/contracts/form/service-section.tsx`, `point-input.tsx` (new); `line-editor.tsx` (delete); `contract-form.tsx` (modify) | section tables |
| `src/components/contracts/detail/contract-header.tsx`, `service-tables.tsx` (modify) | show sharing on detail page |

---

### Task 1: Pure logic — routes, sharing, ordering, validation

**Files:**
- Create: `src/lib/contracts/routes.ts`, `src/lib/contracts/routes.test.ts`
- Modify: `src/lib/contracts/validate.ts`, `src/lib/contracts/validate.test.ts`, `src/components/contracts/form/line-editor.tsx` (only: `sortLines` → re-export/use `orderLinesBySection`), `src/components/contracts/form/contract-form.tsx` (only what the type changes force: `sharedWith: []` in initial state, `computePhase(lines, shareN)` call)

**Interfaces:**
- Produces (`routes.ts`):
  - `normNode(s: string): string` — trim, collapse internal whitespace runs to one space, lower-case (Thai unaffected)
  - `routeKey(a: string, b: string): string` — `[normNode(a), normNode(b)].sort().join(" ⇄ ")`
  - `type SegmentLite = { id: string; nodeA: string; nodeB: string; cableType: CableType | null; distanceKm: string }`
  - `cableAccepts(serviceType: ServiceType, lineCable: CableType | null, segCable: CableType | null): boolean` — DARK_FIBER: seg null or equal to `lineCable ?? "ADSS"` (ADSS/FIG8); OPGW: seg null or OPGW; SUBMARINE: seg null or SUBMARINE; WAVELENGTH: true; others: false
  - `findSegment(segments: SegmentLite[], serviceType, lineCable, origin, destination): SegmentLite | null` — first with equal `routeKey` and `cableAccepts`
  - `newSegmentCable(serviceType, lineCable): CableType | null` — DF → `lineCable ?? "ADSS"`, OPGW → "OPGW", SUBMARINE → "SUBMARINE", WAVELENGTH → null
  - `similarCompanyName(a: string, b: string): boolean` — compare after removing `บริษัท`, `จำกัด`, `(มหาชน)`, `มหาชน`, all whitespace, lower-case
- Produces (`validate.ts`):
  - `LineDraft` gains `shared: boolean` (keep `shareRatio` field for legacy display only; `emptyLine` sets `shared: false`)
  - `RevisionDraft` gains `sharedWith: string[]` (customer ids)
  - `ROUTE_TYPES: ServiceType[]` = DF, SUBMARINE, OPGW, WAVELENGTH, CONDUIT (destination required); BANDWIDTH destination optional; SITE no destination
  - `computeLine(l: LineDraft, shareN = 1): Money | null` — full charge via `lineMonthlyCharge` **without** shareRatio, then if `l.shared && shareN > 1` → `round2(full.dividedBy(shareN))`
  - `lineAmount(l, shareN = 1)`, `computePhase(lines, shareN = 1)` — thread `shareN` through (ADSS maintenance computed on full DF amounts as today, compared to stored DF amounts)
  - `parseRevision(d)` — `shareN = 1 + d.sharedWith.length`; per line: `shared && sharedWith empty` → error `phases.i.lines.j.shared` = `"เลือกบริษัทที่ใช้ร่วมก่อน"`; route types without destination → `phases.i.lines.j.destination` = `"ระบุปลายทาง"`; parsed `shareRatio` = `shared ? D(1).dividedBy(shareN).toDecimalPlaces(6).toString() : null`; parsed revision gains `sharedWith: string[]` (deduped)
  - `orderLinesBySection(lines: LineDraft[]): LineDraft[]` — stable group by `serviceType` in first-appearance order; untyped lines last

- [ ] **Step 1: Write failing tests** (`routes.test.ts`, additions to `validate.test.ts`):
  - `normNode`: `normNode("  ODF  Outdoor ")` = `"odf outdoor"`; `routeKey("ก","ข") === routeKey("ข","ก")`.
  - `findSegment`: seg `{nodeA:"สถานีไฟฟ้าจุน",nodeB:"ODF Outdoor",cableType:"ADSS"}`: DF/ADSS `("odf  outdoor","สถานีไฟฟ้าจุน")` → found; DF/FIG8 → null; OPGW → null; WAVELENGTH → found; seg with `cableType:null` found by OPGW.
  - `similarCompanyName("บริษัท สุริยาพัฒน์ จำกัด","สุริยาพัฒน์")` true; `("บริษัท ก จำกัด (มหาชน)","บริษัท ข จำกัด")` false.
  - `computeLine` shared: DF 4 core × 13.717 km, shared, shareN 2 → `"30177.40"` (from บ.7/2569); BW 12 Mbps shared shareN 2 → `"12345.00"`; DF 4 × 13.717 shared shareN 3 → `round2(60354.80/3)` = `"20118.27"`; not shared → `"60354.80"`.
  - `computePhase` บ.7/2569 DF rows (4×13.717, 6×4.145, 2×0.318, all shared, shareN 2) total `"44205.70"`.
  - `parseRevision`: shared line + `sharedWith: []` → error `"เลือกบริษัทที่ใช้ร่วมก่อน"`; DF line without destination → `"ระบุปลายทาง"`; BW line with origin only → ok; shared line with `sharedWith:["c2"]` → parsed `shareRatio` `"0.5"`, `monthlyAmount` half; typed `monthlyAmount: "12,345.00"` on shared line → stays `"12345.00"`.
  - `orderLinesBySection([BW1, DF1, BW2, SITE1, DF2])` → `[BW1, BW2, DF1, DF2, SITE1]`.
- [ ] **Step 2: Run** `npx vitest run src/lib/contracts` → FAIL.
- [ ] **Step 3: Implement** the interfaces above; update existing tests that relied on `shareRatio` as a percent input to use `shared` + `sharedWith`.
- [ ] **Step 4: Run** → PASS; full checks clean.
- [ ] **Step 5: Commit** `feat(contracts): logic ใช้ร่วม (หารจริง), จับคู่เส้นทาง, ลำดับหมวดตามที่เพิ่ม`

---

### Task 2: Schema + save: sharing partners, auto-created routes

**Files:**
- Modify: `prisma/schema.prisma` (+ migration via `npx prisma migrate dev --name revision_share_partner`), `src/lib/contracts/save.ts`, `src/lib/contracts/save.int.test.ts`, `src/lib/contracts/load-form.ts`, `src/lib/contracts/draft.ts`, `src/lib/contracts/load-detail.ts`, `src/lib/customers/delete.ts`, `src/app/(app)/contracts/actions.ts`

**Interfaces:**
- Consumes: Task 1 `findSegment`, `newSegmentCable`, `routeKey`, `ParsedRevision.sharedWith`.
- Produces:
  - Prisma: `model RevisionSharePartner { id String @id @default(cuid()); revisionId String; revision ContractRevision @relation(...); customerId String; customer Customer @relation(...); @@unique([revisionId, customerId]); @@index([customerId]) }` + back-relations `ContractRevision.sharePartners`, `Customer.sharePartners`
  - `save.ts`: `resolveSegmentsTx(tx: TX, rev: ParsedRevision, ctx: { regionId: string | null; contractNo: string }): Promise<ParsedRevision>` — loads all segments `{id,nodeA,nodeB,cableType,distanceKm}` once; for each line of DF/SUBMARINE/OPGW/WAVELENGTH with no `fiberSegmentId` and both ends: `findSegment` → set id; else create once per `routeKey+newSegmentCable` (`totalCores: 24`, `distanceKm` from the line, `regionId: ctx.regionId`, `note: "สร้างจากสัญญา ${contractNo} — รอข้อมูลจริงจากฝ่ายเทคนิค"`, then 24 `CoreAssignment` FREE rows numbered 1–24, each its own `create`); returns rev with ids filled. Called in `createContractTx`/`reviseContractTx` after validation, before `writeRevision` (so `applyCores` sees the segment).
  - Partner validation (in both tx functions): unknown customer id → `errors.sharedWith = "ไม่พบบริษัทที่ใช้ร่วม"`; includes the contract's customer → `errors.sharedWith = "คู่สัญญาของฉบับนี้ไม่ต้องเลือกในกลุ่มใช้ร่วม"`
  - `writeRevision` writes one `RevisionSharePartner` per `sharedWith` id
  - `ContractFormOptions` gains `points: string[]` (distinct trimmed `nodeA/nodeB` of segments + `origin/destination` of line items, sorted `localeCompare(…, "th")`) and `SegmentOption` already has what `findSegment` needs (map to `SegmentLite`)
  - `RevisionRow` (load-detail) gains `sharedWith: { id: string; companyName: string }[]`
  - `draft.ts` `phasesToDraft` sets `shared = lineItem.shareRatio != null`; when `D(stored).eq(computeLine(draft, n))` is false → `monthlyAmount` = stored (override); new `sharedWithDraft(r: RevisionRow): string[]`
  - `delete.ts`: before deleting revisions, `await tx.revisionSharePartner.deleteMany({ where: { OR: [{ revisionId: { in: revisionIds } }, { customerId }] } })`
  - `actions.ts`: pass `revision.sharedWith`; revise page/create page pass through (no other change)

- [ ] **Step 1: Write failing int tests** in `save.int.test.ts` (rollback pattern, no permanent rows):
  - `one segment for repeated new route`: create contract with 2 DF rows `"จุดทดสอบ ก" → "จุดทดสอบ ข"` and `"จุดทดสอบ ข" → "จุดทดสอบ ก"` → exactly 1 new `FiberSegment` (count before/after inside tx), 24 cores, both lines point to it, `note` contains the contract no.
  - existing route matched: a DF row whose ends equal (case/space-different) an existing seeded segment's nodes → no new segment, `fiberSegmentId` = that segment.
  - partners: `sharedWith: [otherCustomer]` → 1 `RevisionSharePartner`; shared DF row `shareRatio` `0.5`; `sharedWith: [ownCustomer]` → `{ errors: { sharedWith: "คู่สัญญาของฉบับนี้ไม่ต้องเลือกในกลุ่มใช้ร่วม" } }` and nothing written.
- [ ] **Step 2: Run** `npx vitest run src/lib/contracts/save.int.test.ts` → FAIL (must not be skipped).
- [ ] **Step 3: Schema + migration**, then implement the interfaces above. Run `npx prisma generate` if the migration doesn't.
- [ ] **Step 4: Run** → PASS; full checks clean (the customers `delete.int.test.ts` must still pass).
- [ ] **Step 5: Commit** `feat(contracts): กลุ่มใช้ร่วมต่อฉบับ + สร้างเส้นทางใหม่อัตโนมัติไม่ซ้ำของเดิม`

---

### Task 3: Quick-add counterparty + sharing-group picker

**Files:**
- Create: `src/lib/contracts/quick-customer.ts` (+ `quick-customer.int.test.ts`), `src/app/(app)/contracts/customer-actions.ts`, `src/components/contracts/form/quick-customer-sheet.tsx`, `src/components/contracts/form/partner-picker.tsx`
- Modify: `src/components/contracts/form/customer-combobox.tsx`, `src/components/contracts/form/contract-form.tsx`

**Interfaces:**
- Consumes: `parseCustomer` (`src/lib/customers/validate.ts`, takes `{ get(name) }`), Task 1 `similarCompanyName`, `RevisionDraft.sharedWith`.
- Produces:
  - `quickCreateCustomerTx(tx: TX, input: { companyName: string; taxId: string; customerGroup: string }): Promise<{ customer: { id: string; companyName: string } } | { errors: Record<string, string> }>` — `parseCustomer` on a Map built from input (address/region/province empty); tax id already used → `errors.taxId = "เลขประจำตัวผู้เสียภาษีนี้มีในระบบแล้ว"`
  - Server action `quickCreateCustomer(input)` in `customer-actions.ts` — KBT check (else `{ errors: { companyName: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว" } }`), `auditedTransaction({ reason: "เพิ่มคู่สัญญาจากฟอร์มสัญญา" })`, returns the same union (no redirect, no `refresh`)
  - `CustomerCombobox` gains `onCreate?: (typed: string) => void` — when the filtered list is empty or the typed text has no exact match, render a last item `+ เพิ่มคู่สัญญาใหม่: "{typed}"`; also an `exclude?: string[]` prop
  - `QuickCustomerSheet({ open, initialName, customers, onClose, onCreated: (c) => void })` — right `Sheet` 440px: ชื่อบริษัท (prefilled), เลขประจำตัวผู้เสียภาษี, กลุ่มคู่สัญญา (`CUSTOMER_GROUPS`), warning `"มีคู่สัญญาชื่อใกล้เคียง: {name}"` with a confirm checkbox when `similarCompanyName` hits; gold submit "บันทึกคู่สัญญา"
  - `PartnerPicker({ customers, value: string[], exclude: string, onChange, onCreate })` — Base UI Combobox `multiple` with chips; label "ใช้ร่วมกับ (ถ้ามี)"; hint `"สัญญาที่ใช้ร่วม: เลือกบริษัทในกลุ่มที่หารค่าบริการกัน"`
  - `contract-form.tsx`: holds `customers` in state (initial = `options.customers`) so a created customer appears in both pickers; picker placed in "ข้อมูลสัญญา" (create) / the revision card (revise); `rev.sharedWith` bound; exclude the selected counterparty

- [ ] **Step 1: Write failing test** `quick-customer.int.test.ts` (rollback): creates a customer → returned id exists in tx; existing seeded `taxId` → `errors.taxId` and no row; empty name → `errors.companyName`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** lib + action + UI.
- [ ] **Step 4: Run** → PASS; checks clean. **Browser:** on `/contracts/new` type a non-existent name in คู่สัญญา → "+ เพิ่มคู่สัญญาใหม่" → sheet → save → it's selected and earlier-typed fields (เลขที่สัญญา, a phase date) are unchanged. Do not leave test customers: delete via the customers page or a rollback script; if you can't, report the exact name created.
- [ ] **Step 5: Commit** `feat(contracts): เพิ่มคู่สัญญาใหม่จากฟอร์มสัญญา + เลือกกลุ่มใช้ร่วม`

---

### Task 4: Section tables in the form + sharing on the detail page

**Files:**
- Create: `src/components/contracts/form/service-section.tsx`, `src/components/contracts/form/point-input.tsx`
- Delete: `src/components/contracts/form/line-editor.tsx` (move `fp`, `smallInput` to `service-section.tsx` or a tiny `form/bits.tsx`)
- Modify: `src/components/contracts/form/contract-form.tsx`, `src/components/contracts/detail/contract-header.tsx`, `src/components/contracts/detail/service-tables.tsx`, `src/app/(app)/contracts/[id]/page.tsx` (pass `sharedWith`)

**Interfaces:**
- Consumes: Tasks 1–3 (`orderLinesBySection`, `computeLine/computePhase(…, shareN)`, `findSegment`, `options.points`, `options.segments`, `rev.sharedWith`).
- Produces:
  - `ServiceSection({ type, lines, startIndex, pathPrefix, errors, segments, points, shareN, onChange, onRemove })` — one card per section (spec table "หมวดบริการและคอลัมน์" — columns, units and required marks exactly as listed there):
    - header: number circle (color `SERVICE_DOT`), label, DF-only toggle `ADSS | Fig-8` (sets `cableType` on every line), rate input (sets `rate` on every line; default `DEFAULT_RATES[type]`), unit text (`บาท/core/km/เดือน`, `บาท/ความยาวคลื่น/km/เดือน`, `บาท/2 Mbps/วงจร/เดือน`, `บาท/ตู้/เดือน`, `บาท/ท่อย่อย/km/เดือน`), remove-section button (Popover confirm when any row has data)
    - table: `ลำดับ` · route pair (`PointInput` → `PointInput`, arrow between; SITE: single "สถานที่") · quantity columns · `ใช้ร่วม` checkbox (disabled with title `"เลือกบริษัทที่ใช้ร่วมก่อน"` when `shareN === 1`) · amount input (placeholder `formatBaht(calc)` or `"0.00"`; under it `"{full} ÷ {n}"` when shared and not overridden) · row menu `⋯` (เลข core for core-based types, หมายเหตุ, ลบแถว)
    - route tag under the pair for fiber types when both ends set: `"✓ มีในระบบ"` (success tint) — and fill km if empty — or `"ใหม่ · จะบันทึกเส้นทางนี้เพิ่มในระบบ"` (gold tint); if km differs from the matched segment: `"km ต่างจากในระบบ ({km})"`
    - footer rows: DF maintenance row `"ค่าบำรุงรักษา"` when `computePhase(...).adssAdjustment > 0`; `"รวม {label}"`; link button `"+ เพิ่มเส้นทาง"` (route types) / `"+ เพิ่มวงจร"` (BW) / `"+ เพิ่มสถานที่"` (SITE); Enter in the last input of the last row adds a row and focuses its first input
  - `PointInput({ id, value, onChange, points, placeholder, invalid })` — Base UI Combobox (free text allowed) suggesting `points` filtered by contains; BW destination placeholder `"ปลายทาง (ถ้ามี)"`
  - `contract-form.tsx`: per phase render sections from `orderLinesBySection(lines)`; below them chips `"+ {label}"` for service types not yet present (adds `emptyLine(type)` at the end); phase footer total + `"รวมค่าบริการทั้งสิ้น"`; remove the old "อื่น ๆ" untyped group
  - Detail page: `ContractHeader` shows `"ใช้ร่วมกับ: {names joined by ', '}"` when the shown revision has partners; `ServiceTables` shows `"÷ {n}"` (n = `Math.round(1 / Number(shareRatio))`) as small muted text under amounts of rows with `shareRatio`

- [ ] **Step 1: Build** the components and wiring as specified.
- [ ] **Step 2: Checks** clean.
- [ ] **Step 3: Browser** (1440×900; PostgreSQL + `fiberdata-dev` running): on `/contracts/new` key บ.15/2569 annex 3 (DF 3 rows 2×27.257, 6×16.518, 2×0.355 → section total `169,765.20`; BW 3 rows 4/2/2 Mbps → `16,460.00`; SITE 2×1 → `20,000.00`); then key บ.7/2569 with a sharing group of one existing counterparty and all DF rows shared → `44,205.70`, BW row 1 shared → `12,345.00`. Do **not** save. On `/contracts/<บ.2/2569 id>/revise` sections prefill DF → BW → สถานที่ with the original totals (`94,219.80`). Screenshot each.
- [ ] **Step 4: Commit** `feat(contracts): กรอกรายการบริการเป็นตารางตามหมวดแบบในสัญญา`

---

### Task 5: Final verification

- [ ] `npx tsc --noEmit`, `npx eslint src`, `npx vitest run` → all pass, none skipped (paste summary).
- [ ] Grep the changed components for `text-\[1[0-35-79]px\]|฿` → none.
- [ ] Do NOT save a test contract through the UI (contracts have no delete, and audit rows are permanent). End-to-end persistence is covered by the Task 2 rollback integration tests; the detail-page sharing display is checked by temporarily rendering `ServiceTables`/`ContractHeader` with a fixture in a Vitest render-free unit check of the label helpers, or by reading an existing seeded contract that has `shareRatio` rows. Report anything that could only be verified by saving.
- [ ] Screenshots of the form states from Task 4 Step 3 attached to the final report.
