# ใบยืนยันการเชื่อมต่อระบบสื่อสาร Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline). Steps use checkbox syntax.

**Goal:** ฟอร์มที่ กดส./กบท. กรอกหน้างานร่วมกับบริษัท → ส่งให้ กบท. → ส่งต่อไปเป็นต้นร่างใบเสนอ; ส่งออก PDF/Word; พิมพ์ฟอร์มเปล่า

**Architecture:** ตารางใหม่ `ConnectionConfirmation` + `ConnectionLine`; logic บริสุทธิ์ใน `src/lib/connections/` (คอลัมน์ต่อบริการ, validate, แปลงเป็นใบเสนอ, โมเดลเอกสาร);
ส่งออกด้วย docx + pdfmake (ฟอนต์ TH Sarabun New เดิม); UI เป็นหน้าใหม่ใต้ `/quotations/connections`

**Tech Stack:** Next.js App Router, Prisma/PostgreSQL, docx, pdfmake, vitest

**Spec:** `docs/superpowers/specs/2026-12-15-connection-confirmation-design.md`

## Global Constraints

- UI ภาษาไทย ฟอนต์/สีตาม token เดิม; เงินไม่เกี่ยว (ฟอร์มนี้ไม่มีราคา)
- เขียนข้อมูลต้องอยู่ใน `auditedTransaction` (audit log ทุกช่อง)
- ไฟล์ส่งออก: A4 ขอบ 1 นิ้ว (1440 dxa / 72pt), TH Sarabun New 16pt (หมายเหตุ 14pt)
- สิทธิ์: `canManageConnection(user)` = role KBT หรือ TECH (ผู้ใช้ตัวอย่าง กบข./กดส. ในระบบคือ role TECH); สร้างใบเสนอจากใบนี้ = KBT เท่านั้น; EXEC ดูอย่างเดียว
- ลายเซ็น: data URL PNG/JPEG ≤ 700 KB เก็บใน storage (`newFileKey`) — ฝั่งหน้าจอส่งภาพกลับเป็น data URL (`/api/uploads` เป็นของ KBT เท่านั้น จึงไม่ใช้เป็น URL แสดงผล)
- แก้ schema → ถามผู้ใช้เรื่อง `npm run db:export` ตอนจบ; ไม่ commit dump

## Review Focus

1. ส่งให้ กบท. โดยไม่มีรายการ/ไม่ติ๊กรับรอง/ไม่มีบริษัท → ต้องปฏิเสธพร้อมข้อความบอกช่องที่ขาด
2. ใบที่ส่งแล้ว (SENT/QUOTED) แก้ผ่าน action ตรง ๆ ไม่ได้ (ฝั่ง server ไม่ใช่แค่ซ่อนปุ่ม)
3. บริษัทที่พิมพ์ชื่อใหม่ (ไม่มี customerId) → สร้างใบเสนอจากใบนี้ต้องเปิดฟอร์มพร้อมชื่อให้สร้างบริษัทด่วน ไม่พัง
4. ฟอร์มเปล่า/ใบที่ไม่มีรายการ/รายการเกิน 1 หน้า → ส่งออกได้ ไม่ตัดช่องเซ็นแยกจากข้อความรับรอง
5. ภาพลายเซ็นใหญ่เกิน/ชนิดผิด → ปฏิเสธ ไม่เก็บไฟล์ค้าง

---

### Task 1: schema + migration

**Files:** Modify `prisma/schema.prisma`; Create migration `prisma/migrations/<ts>_connection_confirmation/`

**Interfaces — Produces:** model `ConnectionConfirmation` (id, regionId, provinceName, siteName, customerId?, companyName, repName, repPhone, visitDate?, preparedDate, certified, status ConnectionStatus, sentAt?, quotationId? @unique,
peaSignerName/Position/Date?/SignatureKey?, companySignerName/Position/Date?/SignatureKey?, createdBy, createdAt, updatedAt, lines),
model `ConnectionLine` (id, confirmationId, lineNo, serviceType, cableType?, origin, destination?, quantity Decimal(10,2), quantityUnit, distanceKm? Decimal(10,3), circuitCount Int?, identifiers String, note String?),
enum `ConnectionStatus { DRAFT SENT QUOTED }`

- [ ] เพิ่ม enum/model + relation กลับใน Region, Customer, Quotation (`connection ConnectionConfirmation?`)
- [ ] `npx prisma migrate dev --name connection_confirmation` แล้ว `npx prisma generate`
- [ ] commit

### Task 2: logic บริสุทธิ์ + test (`src/lib/connections/`)

**Files:** Create `columns.ts`, `validate.ts`, `to-quotation.ts`, `permissions.ts` + `*.test.ts`

**Interfaces — Produces:**
- `SERVICE_COLUMNS: Record<ServiceType, { key: ColKey; label: string; width: number }[]>` ColKey ∈ cableType|origin|destination|distanceKm|quantity|circuitCount|identifiers|note (หน่วยตามบริการ `UNIT_OF: Record<ServiceType, QuantityUnit>`)
- `type ConnectionDraft`, `type ConnectionLineDraft`, `emptyConnection()`, `parseConnection(d, mode: "draft"|"send") => {ok:true,data}|{ok:false,errors}`
- `groupByService(lines): {serviceType, lines}[]` (เรียงตาม `SERVICE_ORDER`)
- `toQuotationDraft(c: ConnectionForQuote, ids): QuotationDraft` — บริษัท, 1 ระยะ, แถวตามรายการ; `identifiers` + `note` ต่อกันใน `note` ของแถว; ราคาว่าง
- `canManageConnection(user)`, `canMakeQuotation(user)`

Tests (RED ก่อน): send mode ปฏิเสธเมื่อไม่มีบริษัท/รายการ/ไม่ติ๊กรับรอง/ไม่มีวันที่เข้าพื้นที่; draft mode ผ่านแม้ว่าง (ยกเว้นเขต); ลายเซ็นชนิดผิด/ใหญ่เกิน; groupByService เรียงและตัดกลุ่มว่าง;
toQuotationDraft รวมหมายเลข core ในหมายเหตุ; permissions ตามตาราง

### Task 3: โมเดลเอกสาร + ส่งออก

**Files:** Create `src/lib/connections/document.ts` (+test), `docx.ts`, `pdf.ts`, `export.test.ts`

**Interfaces — Produces:** `buildConnectionDoc(c: ConnectionForDoc | null): ConnectionDoc` (null = ฟอร์มเปล่า: ทุกบริการ ประเภทละ 2 แถวว่าง); `connectionDocx(doc): Promise<Buffer>`; `connectionPdf(doc): Promise<Buffer>`
ลายเซ็นเป็น `Buffer`+ชนิดใน `ConnectionDoc.signatures`; ช่องว่างพิมพ์เส้นให้เซ็น

- [ ] test: doc ว่างมี 7 ตาราง × 2 แถว; doc จริงมีเฉพาะบริการที่ใช้; หัวมีวันที่จัดทำ และวันที่ส่งเมื่อ SENT; ส่งออกคืน buffer ขึ้นต้นด้วย `%PDF` / `PK`
- [ ] implement ตามรูปแบบ `src/lib/quotations/docx.ts` / `pdf.ts` (ตารางเส้นเต็ม, หัวตารางซ้ำ, `cantSplit`, ช่องเซ็นอยู่ท้ายและ keep-with-previous)

### Task 4: server — loader, actions, notification, export route

**Files:** Create `src/lib/connections/{load,save}.ts`, `src/app/(app)/quotations/connections/actions.ts`, `src/app/api/connections/[id]/export/route.ts`, `src/app/api/connections/blank/route.ts`; Modify `src/lib/notifications/{rules,categories}.ts`, `src/app/(app)/quotations/actions.ts`

**Interfaces — Produces:** `saveConnection(id|null, prev, fd)`, `sendConnection(id)`, `reopenConnection(id, reason)`, `deleteConnection(id)` (เฉพาะร่าง);
`loadConnections()`, `loadConnection(id)` (ลายเซ็นเป็น data URL); แจ้งเตือน type `CONNECTION_SENT` หมวด `TO_QUOTE` "รอทำใบเสนอ" ในแท็บ KBT;
`saveQuotation` รับ `fromConnection` (hidden) → ผูก `quotationId` + สถานะ QUOTED ใน transaction เดียวกัน

- [ ] actions ตรวจสิทธิ์ + สถานะฝั่ง server; ลายเซ็นเก็บ storage และลบไฟล์เมื่อ transaction ล้ม
- [ ] test: `categoryOf("CONNECTION_SENT","KBT")` = TO_QUOTE; tabs KBT มี TO_QUOTE
- [ ] route ส่งออก: `format=pdf|docx` ตรวจล็อกอิน

### Task 5: UI

**Files:** Create under `src/components/connections/` (`connection-form.tsx`, `service-table.tsx`, `signature-field.tsx`, `connection-list.tsx`, `views-tabs.tsx`) และหน้า `src/app/(app)/quotations/connections/{page,new/page,[id]/page}.tsx`; Modify `src/app/(app)/quotations/{page.tsx,new/page.tsx}` (แท็บ + `?from=`)

- [ ] หน้าแผ่นกระดาษ 5 หัวข้อตามภาพร่าง; ตารางต่อบริการ + ปุ่ม "เพิ่มตารางบริการ"; ติ๊กรับรอง; ลายเซ็นวาด/อัปโหลด; วันที่จัดทำเติมวันนี้ แก้ได้; วันที่ส่งอัตโนมัติ
- [ ] หัวหน้า: สถานะ, ปุ่ม พิมพ์ฟอร์มเปล่า / ส่งออก / บันทึกร่าง / ส่งให้ กบท. / ถอนกลับ / สร้างใบเสนอจากใบนี้
- [ ] `/quotations/new?from=<id>` เติมฟอร์มใบเสนอ (บริษัทใหม่ → เปิดแผงสร้างบริษัทด่วนพร้อมชื่อ)

### Task 6: เอกสารและตรวจ

- [ ] `AGENTS.md` Agent notes, `docs/PLAN.md`; typecheck, eslint, vitest, build; ทดลองในเบราว์เซอร์ (สร้าง→ส่ง→ส่งออก→สร้างใบเสนอ); push + PR; ถามเรื่อง `db:export`
