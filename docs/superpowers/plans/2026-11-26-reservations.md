# การจอง core / port (Reservation) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** กบท. และ กบข./กดส. จอง core fiber หรือ port bandwidth ให้ลูกค้าที่ยังไม่มีสัญญาได้ (การจอง 1 รายการ = ชุดของ core หรือ port อย่างใดอย่างหนึ่ง) แล้วให้ กบท. ผูกสัญญาทีหลังโดยใช้เลขเดิม

**Architecture:** ตาราง `Reservation` ใหม่ + คอลัมน์ `reservationId` ที่ `CoreAssignment` และ `BandwidthPort`; สถานะของการจองคำนวณจากรายการที่ผูก (`syncReservationsTx`) ไม่ใช่กรอกมือ; การผูกสัญญาใช้เส้นทางเดิม (แผงระบุเลข core, `applyCores` ของสัญญา, ฟอร์ม port ของวงจร) โดยยอมรับ core/port ที่จองไว้; ดูรายการจากปุ่ม "การจอง (n)" ในหน้า `/fiber` และ `/bandwidth` (แผงข้างจอ) ไม่มีหน้าใหม่

**Tech Stack:** Next.js 16 App Router + server actions, Prisma 7 + PostgreSQL, Vitest (`*.test.ts` unit, `*.int.test.ts` ใช้ DB จริงแบบ rollback), Tailwind 4 tokens, `SidePanel` (`src/components/fiber/side-panel.tsx`)

**Spec:** `docs/superpowers/specs/2026-11-26-reservations-design.md` (อนุมัติ 2026-11-26 — อ่านหัวข้อ 5.1 "ข้อที่ผู้เขียนตัดสินเอง" ก่อนเริ่ม)

## Global Constraints

- ทุกการเขียนข้อมูลผ่าน `auditedTransaction(actor, fn)` (`src/lib/audit`); เขียนทีละแถว (ไม่ใช้ `createMany`/nested create) ให้ audit ได้ id
- UI ภาษาไทย; สีใช้ token เท่านั้น (ดู `CORE_CELL.RESERVED` ใน `src/components/fiber/core-tone.tsx`); ฟอนต์ Anuphan; ปุ่มหลักใช้ `buttonVariants`
- migration เขียนเป็น SQL ใน `prisma/migrations/<timestamp>_<name>/migration.sql` แล้ว `npx prisma migrate deploy` + `npx prisma generate`; หลัง generate dev server :3000 ต้อง restart (แจ้งผู้ใช้ ห้าม restart เอง)
- สิทธิ์: จอง/แก้รายละเอียด/ย้ายเลข/ยกเลิก = `KBT` + `TECH`; `EXEC` ดูอย่างเดียว; การตั้งสถานะ core อื่น (ว่าง/กฟภ.ใช้เอง/ชำรุด) ยัง `KBT` เท่านั้น
- ไม่เขียนทับข้อมูลสัญญา (CLAUDE.md); การจองไม่นับเป็น "ใช้งาน" และไม่เกิดค่าบริการ
- งานทำใน worktree แยก: `git worktree add ../Fiberdata-reservations -b feat/reservations main` (โฟลเดอร์ `D:\Fiberdata` ใช้ร่วมหลาย session — ห้าม `git switch`); เปิด PR เข้า `main` ตาม `docs/PLAN.md`
- ขั้น "Commit" ทำเมื่อผู้ใช้สั่งเท่านั้น (`docs/PLAN.md`); ข้อความ commit ภาษาไทย ละเอียดพอให้ session ถัดไปทำต่อ; อัปเดต `docs/PLAN.md` + `AGENTS.md` ก่อน commit (Task 11)
- ก่อนจบแต่ละ task: `npx tsc --noEmit -p .` และ `npx vitest run <ไฟล์ของ task>` ผ่าน; int test ต้องการ PostgreSQL ที่ `localhost:5432` ทำงานอยู่ (ถ้าไม่ทำงาน แจ้งผู้ใช้ ห้ามข้าม)

## Review Focus

อินพุต/สถานการณ์ที่ spec ไม่ได้พูดถึงแต่มีโอกาสพัง (แต่ละข้อมีเทสต์ใน task ที่ระบุ):
1. จอง core ที่ถูกจอง/ใช้อยู่แล้ว (สองคนกดพร้อมกัน) → ต้อง error `core N ไม่ว่าง` ไม่ทับกัน (Task 2, 3)
2. ย้ายเลขที่จองไปยัง core ไม่ว่าง หรือเลขนอกช่วง → error และข้อมูลไม่เปลี่ยน (Task 3)
3. ยกเลิกการจองที่ผูกสัญญาไปบางส่วนแล้ว → ปล่อยเฉพาะส่วนที่ยังเปิด ส่วนที่ผูกแล้วคงเดิม สถานะการจองเป็น "ผูกสัญญาแล้ว" (Task 3)
4. core ที่ `RESERVED` แบบเดิม (ไม่มี `reservationId`) ถูกสัญญา claim ได้ ไม่หลุดเป็น "รอระบุ" (Task 4)
5. สัญญาของบริษัท B claim core ที่จองไว้ให้บริษัท A → ผูกได้ ไม่ crash การจอง A เป็น "ผูกสัญญาแล้ว" (Task 4)

---

### Task 1: Schema + migration + labels

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/20261126090000_reservations/migration.sql`
- Create: `src/lib/reservations/labels.ts`

**Interfaces:**
- Produces (Prisma): enums `ReservationKind { FIBER BANDWIDTH }`, `ReservationOrgKind { INTERNAL EXTERNAL }`, `ReservationStatus { OPEN LINKED CANCELLED }`; model `Reservation { id, kind, requesterName, phone, orgKind, orgName, customerId?, reason, status @default(OPEN), contractId?, createdBy, createdAt, updatedAt, cores CoreAssignment[], ports BandwidthPort[] }` พร้อม `@@index([kind, status])`; `CoreAssignment.reservationId String?` + relation + `@@index([reservationId])`; `BandwidthPort.reservationId String?` + relation + `@@index([reservationId])`; back-relation `reservations Reservation[]` ที่ `Customer` และ `Contract`
- Produces (`labels.ts`): `ORG_KIND_LABEL: Record<ReservationOrgKind,string>` (INTERNAL "ภายใน กฟภ.", EXTERNAL "ภายนอก"), `RESERVATION_STATUS_LABEL: Record<ReservationStatus,string>` (OPEN "รอผูกสัญญา", LINKED "ผูกสัญญาแล้ว", CANCELLED "ยกเลิก"), `RESERVATION_KIND_LABEL` (FIBER "Fiber", BANDWIDTH "Bandwidth")

- [ ] **Step 1: Edit `schema.prisma`** ตาม Interfaces (ชื่อ enum/ฟิลด์ตรงตามนี้); คอมเมนต์ `///` ไทยสั้น ๆ ที่ model และฟิลด์ `status` ว่าคำนวณจากรายการ
- [ ] **Step 2: เขียน `migration.sql`** (CREATE TYPE ×3, CREATE TABLE "Reservation", ALTER TABLE ... ADD COLUMN "reservationId" ×2, FK `ON DELETE SET NULL`, CREATE INDEX) — ดูแบบอย่างจาก `prisma/migrations/20261123090000_bandwidth_devices`
- [ ] **Step 3: Run** `npx prisma migrate deploy && npx prisma generate` — Expected: `All migrations have been successfully applied` และ generate สำเร็จ
- [ ] **Step 4: เขียน `labels.ts`** ตาม Interfaces
- [ ] **Step 5: Run** `npx tsc --noEmit -p .` — Expected: ไม่มี error
- [ ] **Step 6: Commit** `git add prisma src/lib/reservations/labels.ts` — "feat(reservations): schema Reservation + reservationId ที่ core/port"

---

### Task 2: Pure logic — validate + compute

**Files:**
- Create: `src/lib/reservations/validate.ts`, `src/lib/reservations/compute.ts`
- Test: `src/lib/reservations/validate.test.ts`, `src/lib/reservations/compute.test.ts`

**Interfaces:**
- Consumes: `Parsed`, `FieldErrors` จาก `@/lib/sites/validate`; `CoreRow`, `Planned` จาก `@/lib/fiber/compute`; `parseCoreNumbers(raw: string): number[] | null` จาก `@/lib/fiber/validate` (ใช้กับ port ด้วย)
- Produces (`validate.ts`): `type ReservationInput = { requesterName: string; phone: string | null; orgKind: "INTERNAL" | "EXTERNAL"; orgName: string; customerId: string | null; reason: string }`; `parseReservation(src: { get(name: string): unknown }): Parsed<ReservationInput>`
- Produces (`compute.ts`):
  - `canReserve(role: string): boolean` — true เฉพาะ `"KBT"` และ `"TECH"`
  - `reservationStatus(open: number, bound: number): ReservationStatus` — open>0 → `OPEN`; ไม่งั้น bound>0 → `LINKED`; ไม่งั้น `CANCELLED`
  - `planReserveCores(rows: CoreRow[], numbers: number[], totalCores: number): Planned<{ ids: string[] }>`
  - `planReservePorts(portCount: number, used: number[], numbers: number[]): Planned<{ numbers: number[] }>`
  - `portOwnerOf(i: ReservationInput): { ownerType: AssetOwnerType; ownerCustomerId: string | null; ownerName: string | null }`

- [ ] **Step 1: Write failing tests** (`validate.test.ts`): ข้อมูลครบ → `ok` และตัด/ยุบช่องว่าง; ขาดชื่อ/หน่วยงาน/เหตุผล → error ข้อความ "ระบุชื่อผู้ขอจอง", "ระบุชื่อหน่วยงาน", "ระบุเหตุผล"; เบอร์ติดต่อ **ไม่บังคับ** (ว่าง → `phone: null`); เบอร์ที่กรอกแต่ `abc` → "เบอร์ติดต่อไม่ถูกต้อง" (อนุญาต ตัวเลข ช่องว่าง `-` `+` `(` `)` ไม่เกิน 30 ตัว); `orgKind` นอก INTERNAL/EXTERNAL → "เลือกภายใน/ภายนอก"; `customerId` ถูกทิ้ง (null) เมื่อ `orgKind=INTERNAL`; เหตุผลยาวเกิน 500 → error
- [ ] **Step 2: Write failing tests** (`compute.test.ts`): `canReserve("KBT"|"TECH")` true, `"EXEC"` false; `reservationStatus(1,0)=OPEN`, `(0,2)=LINKED`, `(0,0)=CANCELLED`; `planReserveCores` — ว่างทั้งหมด → `{ids}` ตามเลขที่ขอ, core `RESERVED` (Review Focus 1) → error `core 5 ไม่ว่าง`, core ผูกสัญญา → error ไม่ว่าง, เลข 0 หรือ > totalCores → error `เส้นทางนี้มี core 1–N`, เลขซ้ำ/ว่าง → error; `planReservePorts` — เลขที่อยู่ใน `used` → `port N ไม่ว่าง`, เกินช่วง → `อุปกรณ์นี้มี port 1–N`; `portOwnerOf`: มี `customerId` → `{CUSTOMER, id, null}`; INTERNAL ไม่มี customer → `{PEA, null, orgName}`; EXTERNAL ไม่มี customer → `{OTHER, null, orgName}`
- [ ] **Step 3: Run** `npx vitest run src/lib/reservations` — Expected: FAIL (module ไม่มี)
- [ ] **Step 4: Implement** ตาม Interfaces; `parseReservation` ใช้ helper `text`/`orNull` แบบเดียวกับ `src/lib/bandwidth/validate.ts`; `planReserveCores` ตรวจ "ว่าง" = `status === "FREE" && !serviceLineItemId`
- [ ] **Step 5: Run** `npx vitest run src/lib/reservations` — Expected: PASS
- [ ] **Step 6: Commit** — "feat(reservations): validate + แผนจอง core/port (pure) พร้อม test"

---

### Task 3: Save — ฝั่ง core + สถานะการจอง

**Files:**
- Create: `src/lib/reservations/save.ts`
- Modify: `src/lib/dashboard/format.ts` (`ENTITY_LABEL.Reservation = "การจอง"`, `FIELD_LABEL` เพิ่ม requesterName "ผู้ขอจอง", phone "เบอร์ติดต่อ", orgName "หน่วยงาน", reason "เหตุผล", status ใช้ของเดิม), `src/lib/dashboard/audit-text.ts` (แผนที่หน้า/ส่วน: `Reservation: ["หน้าการจอง", "การจอง"]`)
- Test: `src/lib/reservations/save.int.test.ts`

**Interfaces:**
- Consumes: Task 2 (`planReserveCores`, `reservationStatus`, `ReservationInput`); `Saved` จาก `@/lib/fiber/save`; `TX` จาก `@/lib/db`
- Produces (`save.ts`):
  - `FREED_CORE = { status: "FREE", serviceLineItemId: null, statusReason: null, usedBy: null, reservationId: null } as const` — ใช้ทุกที่ที่คืน core เป็นว่าง
  - `createCoreReservationTx(tx: TX, segmentId: string, numbers: number[], input: ReservationInput, actor: string): Promise<Saved<{ id: string }>>` — สร้าง `Reservation{kind:FIBER}` ก่อน แล้วอัปเดต core ทีละตัว `status:"RESERVED", reservationId, statusReason: input.reason, usedBy: orgName`; ถ้ามี `customerId` ใช้ชื่อบริษัทเป็น `orgName` (ไม่พบ → error `customerId: "ไม่พบคู่สัญญานี้"`); เส้นทางลบแล้ว (`deletedAt`) → MISSING
  - `updateReservationTx(tx: TX, id: string, input: ReservationInput): Promise<Saved>` — เฉพาะ `status = OPEN`; แก้ฟิลด์การจอง + core ที่ยังเปิด (`statusReason`, `usedBy`) + port ที่ยังเปิด (owner จาก `portOwnerOf`)
  - `cancelReservationTx(tx: TX, id: string): Promise<Saved>` — ปล่อยทุกรายการที่ยังเปิด (core → `FREED_CORE`, port → ลบแถว) แล้ว `syncReservationsTx`
  - `releaseItemTx(tx: TX, reservationId: string, itemId: string): Promise<Saved>` — `itemId` = id ของ `CoreAssignment` หรือ `BandwidthPort` ที่ผูกการจองนั้นและยังเปิด; ปล่อยแล้ว sync
  - `moveReservedCoreTx(tx: TX, segmentId: string, from: number, to: number): Promise<Saved>` — `from` ต้องเป็น `RESERVED` ที่มี `reservationId`; `to` ต้อง FREE ไม่ผูกสัญญา และอยู่ใน 1..totalCores; `to` รับ `status/reservationId/statusReason/usedBy` ของ `from`, `from` เป็น `FREED_CORE`
  - `syncReservationsTx(tx: TX, ids: string[]): Promise<void>` — ต่อ id: `open` = core `RESERVED` + port `contractId=null` ที่ผูกการจอง; `bound` = core `IN_USE` + port `contractId≠null`; ตั้ง `status = reservationStatus(open, bound)` และ `contractId` = สัญญาของรายการที่ผูก (core ผ่าน `serviceLineItem.phase.revision.contractId`, port จาก `contractId`) — อัปเดตเมื่อค่าเปลี่ยนเท่านั้น
  - `reservationIdsOfCoresTx(tx: TX, where: Prisma.CoreAssignmentWhereInput): Promise<string[]>` — คืน `reservationId` ไม่ซ้ำ (ไม่รวม null) ของ core ที่ตรงเงื่อนไข ใช้เรียกก่อนอัปเดตเพื่อ sync หลังอัปเดต

- [ ] **Step 1: Write failing int tests** (pattern จาก `src/lib/fiber/save.int.test.ts`: `rolledBack(kbt, async (tx) => …)`): (a) สร้างเส้นทางตัวอย่างด้วย `createSegmentTx` แล้ว `createCoreReservationTx(tx, id, [5,6], input, "test-kbt")` → `ok`, core 5,6 เป็น `RESERVED` + `reservationId` เดียวกัน + `usedBy`=orgName, `AuditLog` entity `Reservation` มี 1 แถว; (b) จอง core 5 ซ้ำ → `{message/errors}` มี "core 5 ไม่ว่าง" และ core 5 ไม่เปลี่ยน (Review Focus 1); (c) `moveReservedCoreTx(5→9)` สำเร็จ: core 9 เป็น `RESERVED` เดิม core 5 `FREE` + `reservationId` null; ย้ายไป core ที่ `RESERVED`/นอกช่วง → error และไม่มีอะไรเปลี่ยน (Review Focus 2); (d) `releaseItemTx` ปล่อย core 6 → การจองยัง `OPEN` (เหลือ core 9); ปล่อยตัวสุดท้าย → `CANCELLED`; (e) `cancelReservationTx` ปล่อยครบ + `CANCELLED`; (f) จำลองผูกบางส่วน (ตั้ง core หนึ่งเป็น `IN_USE` ด้วย `tx.coreAssignment.update` แล้ว `syncReservationsTx`) → ยกเลิก: ปล่อยเฉพาะที่ยังเปิด การจองเป็น `LINKED` (Review Focus 3); (g) `updateReservationTx` แก้เหตุผล → core ที่ยังเปิดได้ `statusReason` ใหม่; การจองที่ไม่ใช่ `OPEN` → error
- [ ] **Step 2: Run** `npx vitest run src/lib/reservations/save.int.test.ts` — Expected: FAIL
- [ ] **Step 3: Implement** `save.ts` ตาม Interfaces (ข้อความ error ไทยตามเทสต์); เพิ่ม label ใน `dashboard/format.ts` และ `audit-text.ts`
- [ ] **Step 4: Run** `npx vitest run src/lib/reservations src/lib/dashboard` — Expected: PASS
- [ ] **Step 5: Commit** — "feat(reservations): จอง/แก้/ย้าย/ปล่อย/ยกเลิก core + สถานะการจองคำนวณจากรายการ"

---

### Task 4: ผูกสัญญาและคืน core — ให้ core ที่จองถูกผูกได้ และคงสถานะการจองให้ตรง

**Files:**
- Modify: `src/lib/fiber/compute.ts` (`planLineCores` ที่ตรวจ "ว่าง", บรรทัด ~129), `src/lib/fiber/save.ts` (`assignLineCoresTx`, `deleteSegmentTx` ไม่แก้), `src/lib/fiber/labels.ts` (`SETTABLE_CORE_STATUSES` ตัด `"RESERVED"`), `src/lib/contracts/save.ts` (`applyCores` ~218-235), `src/lib/contracts/cancel.ts` (`releaseCoresTx` ~23), `src/lib/contracts/delete.ts` (~47)
- Test: `src/lib/fiber/compute.test.ts`, `src/lib/fiber/validate.test.ts`, `src/lib/reservations/bind.int.test.ts` (ใหม่), และเทสต์เดิมใน `src/lib/contracts/*.int.test.ts` ที่พึ่ง "core RESERVED → รอระบุ" (ปรับให้ใช้ `PEA_INTERNAL` เป็นตัวอย่าง "ไม่ว่าง")

**Interfaces:**
- Consumes: Task 3 (`FREED_CORE`, `syncReservationsTx`, `reservationIdsOfCoresTx`)
- Produces: พฤติกรรม — core `RESERVED` ผูกได้เหมือน core `FREE` (ทั้ง `planLineCores` และ claim ใน `applyCores`); claim ล้าง `statusReason`/`usedBy` แต่คง `reservationId`; ทุกที่ที่คืน core เป็นว่างใช้ `FREED_CORE`; หลังผูก/คืนเรียก `syncReservationsTx` กับ reservationId ที่ได้ก่อนอัปเดต

- [ ] **Step 1: Write failing tests**: `compute.test.ts` — `planLineCores` ยอม claim core `RESERVED` (ไม่ผูกสัญญา) และยัง error `core N ไม่ว่าง` กับ `PEA_INTERNAL`/`FAULTY`/ผูกสัญญาอื่น; `validate.test.ts` — `parseCoreStatus` ไม่รับ `RESERVED` อีก (ข้อความ error เดิมของสถานะไม่ถูกต้อง); `bind.int.test.ts` — (a) จอง core 5 ให้บริษัท A แล้ว `assignLineCoresTx` ของรายการสัญญาบริษัท B เลือก core 5 → core 5 `IN_USE` ผูกรายการ, การจองเป็น `LINKED` + `contractId` ของสัญญา B (Review Focus 5); (b) core `RESERVED` แบบเดิมไม่มี `reservationId` ถูก claim ผ่าน `applyCores` (สร้างสัญญาที่ระบุเลขนั้น) → ได้ `IN_USE` ไม่เกิดแถว `PENDING` ใหม่ (Review Focus 4); (c) ยกเลิกสัญญา (`cancelContractTx` ถึงวันคืน) ที่ถือ core ที่ผูกจากการจอง → core `FREE` + `reservationId` null + การจองเป็น `CANCELLED`; (d) แก้เลข core ออก (`assignLineCoresTx` ปล่อย core) → เช่นเดียวกับ (c)
- [ ] **Step 2: Run** `npx vitest run src/lib/fiber src/lib/reservations/bind.int.test.ts` — Expected: FAIL
- [ ] **Step 3: Implement** — `planLineCores`: เงื่อนไขไม่ว่าง = `!["FREE","RESERVED"].includes(row.status) || row.serviceLineItemId`; `assignLineCoresTx` และ `applyCores`: ก่อนอัปเดตเรียก `reservationIdsOfCoresTx` สำหรับ core ที่จะ claim/release แล้ว `syncReservationsTx` หลังอัปเดต; claim ใน `applyCores` ค้นด้วย `status: { in: ["FREE","RESERVED"] }`; ที่ release ใน `assignLineCoresTx`, `applyCores`, `cancel.ts`, `delete.ts` ใช้ `...FREED_CORE`; ตัด `RESERVED` ออกจาก `SETTABLE_CORE_STATUSES` (core `RESERVED` แบบเดิมยังตั้งเป็นว่างได้)
- [ ] **Step 4: Run** `npx vitest run src/lib` — Expected: PASS ทั้งหมด (รวม int test สัญญาเดิม)
- [ ] **Step 5: Commit** — "feat(reservations): สัญญาผูก core ที่จองได้ และคืน core แล้วสถานะการจองตามไปด้วย"

---

### Task 5: ฝั่ง port — จอง ผูก และตัวนับ

**Files:**
- Modify: `src/lib/reservations/save.ts`, `src/lib/bandwidth/load.ts` (`PortCounts`, `countPorts`, `getDevice`, `PortRow`, `loadSiteDevices`, `loadDeviceTotals`), `src/lib/bandwidth/load-circuits.ts` (ที่นับ/แสดง port), `src/components/bandwidth/port-tone.tsx` (คีย์ `RESERVED`)
- Test: `src/lib/bandwidth/load-points.test.ts` หรือไฟล์ใหม่ `src/lib/bandwidth/count.test.ts`, `src/lib/reservations/save.int.test.ts` (เพิ่ม)

**Interfaces:**
- Consumes: Task 2 (`planReservePorts`, `portOwnerOf`), Task 3 (`syncReservationsTx`)
- Produces (`save.ts`): `createPortReservationTx(tx: TX, deviceId: string, numbers: number[], input: ReservationInput, actor: string): Promise<Saved<{ id: string }>>` — สร้าง `Reservation{kind:BANDWIDTH}` แล้วสร้างแถว `BandwidthPort` ต่อ port (`reservationId`, owner จาก `portOwnerOf`, `contractId` null, `updatedBy: actor`, `note: reason`); `bindPortTx(tx: TX, deviceId: string, portNo: number, line: { customerId: string; contractId: string; origin: string; destination: string | null }, actor: string): Promise<Saved>` — port ต้องมี `reservationId` และ `contractId` เป็น null มิฉะนั้น error `port นี้ไม่ได้จองไว้`; อัปเดตเป็น `{ownerType:"CUSTOMER", ownerCustomerId, ownerName:null, contractId, lineOrigin, lineDestination, updatedBy}` แล้ว sync
- Produces (`load.ts`): `type PortCounts = { total; customer; pea; other; reserved; free }`; `countPorts(total: number, ports: { ownerType: AssetOwnerType; reservationId: string | null; contractId: string | null }[]): PortCounts` — port ที่ `reservationId≠null && contractId=null` นับเป็น `reserved` (ไม่นับใน customer/pea/other); `free = max(0, total - ports.length)`; `PortRow.reservation: { id: string; orgName: string; requesterName: string; phone: string | null; reason: string } | null`; `loadDeviceTotals()` คืน `{ devices, ports, used, reserved }` โดย `used` ไม่รวมที่จองไว้

- [ ] **Step 1: Write failing tests**: `countPorts(48, […])` — port ที่จองไม่นับเป็น customer/other/pea; `reserved` ถูกต้อง; port ที่จองแล้วผูกสัญญา (`contractId≠null`) นับตามเจ้าของ; int test — `createPortReservationTx(tx, dev, [3,4], input, "test-kbt")` → แถว port 3,4 `reservationId` เดียวกัน `contractId` null owner ตาม `portOwnerOf`; จอง port 3 ซ้ำ → "port 3 ไม่ว่าง"; `movePortTx` (ของเดิม) ย้าย port ที่จองแล้ว `reservationId` ติดไปด้วย; `bindPortTx` ผูกกับวงจรของสัญญา → owner เป็น CUSTOMER, `contractId` ตั้งแล้ว, การจองเป็น `LINKED`; `bindPortTx` กับ port ที่ไม่ได้จอง → error; `releaseItemTx` ปล่อย port → แถวถูกลบ
- [ ] **Step 2: Run** — Expected: FAIL
- [ ] **Step 3: Implement** ตาม Interfaces; ทุกที่ที่เรียก `countPorts` หรือนับ `bandwidthPort` (`grep -rn "countPorts\|bandwidthPort" src`) ต้องส่ง/เลือก `reservationId`, `contractId` เพิ่ม และไม่นับ port ที่จองเป็น "ใช้อยู่"; เพิ่มสี `RESERVED` ใน `PORT_CELL`/`PORT_DOT` (คู่เดียวกับ `CORE_CELL.RESERVED`/`CORE_DOT.RESERVED`)
- [ ] **Step 4: Run** `npx vitest run src/lib && npx tsc --noEmit -p .` — Expected: PASS
- [ ] **Step 5: Commit** — "feat(reservations): จอง/ผูก port และตัวนับ port ที่จองแยกจากใช้อยู่"

---

### Task 6: แจ้งเตือน

**Files:**
- Modify: `src/lib/notifications/rules.ts`, `src/components/shell/notifications.tsx`, `src/components/shell/notification-bell.tsx`
- Test: `src/lib/notifications/rules.test.ts`

**Interfaces:**
- Consumes: Task 1 (model `Reservation` สร้างผ่าน audit extension → `ChangeEvent.model = "Reservation"`)
- Produces: `NotificationType` เพิ่ม `"RESERVATION_CREATED"`; `payload: { text, reservationId, kind, href }` โดย `href` = `/fiber?reservations=1` (FIBER) หรือ `/bandwidth?reservations=1` (BANDWIDTH); `BellItem` เพิ่ม `href?: string`

- [ ] **Step 1: Write failing tests** ใน `rules.test.ts`: (a) `Reservation` create โดย `TECH` → แจ้ง `KBT` 1 รายการ type `RESERVATION_CREATED` ข้อความมีชื่อหน่วยงาน ชื่อผู้ขอ เบอร์ (เฉพาะเมื่อกรอก) และ "รอ กบท. ผูกสัญญา" + `payload.href`; (b) โดย `KBT` → แจ้ง `KBK` และ `KDS` อย่างละ 1 (ไม่มี "รอ กบท."); (c) `update` ของ Reservation → ไม่แจ้ง; (d) `CoreAssignment` update โดย KBT ที่มี `reservationId` (ทั้งเข้าและออกจากการจอง) → ไม่แจ้ง `CORE_CHANGED`; ที่ไม่มี `reservationId` ยังแจ้งตามเดิม
- [ ] **Step 2: Run** `npx vitest run src/lib/notifications` — Expected: FAIL
- [ ] **Step 3: Implement** — เคส `"Reservation"` ใน `notificationsForChange`; เคส `CoreAssignment` คืน `[]` เมื่อ `e.before?.reservationId || row.reservationId`; `notifications.tsx` อ่าน `payload.href` ส่งเข้า `BellItem`; `notification-bell.tsx` แสดงรายการเป็น `<Link href>` เมื่อมี `href`
- [ ] **Step 4: Run** `npx vitest run src/lib/notifications` — Expected: PASS
- [ ] **Step 5: Commit** — "feat(reservations): แจ้งเตือนการจอง (TECH→กบท., กบท.→กบข./กดส.) พร้อมลิงก์"

---

### Task 7: Load + server actions

**Files:**
- Create: `src/lib/reservations/load.ts`, `src/app/(app)/reservations/actions.ts`
- Modify: `src/lib/fiber/load.ts` (`CoreCell.reservation`, `getSegment`, `SegmentDetail.reservations`), `src/lib/contracts/load-cores.ts` (cell เดียวกัน)
- Test: `src/lib/reservations/load.int.test.ts`

**Interfaces:**
- Consumes: Tasks 2–5
- Produces (`load.ts`):
  - `type ReservationItem = { id: string; label: string; href: string; open: boolean }` (core: label `core 5 · ต้นทาง → ปลายทาง`, href `/fiber/<segmentId>`; port: label `port 3 · <สถานที่> · <อุปกรณ์>`, href `/bandwidth/devices/<deviceId>`)
  - `type ReservationRow = { id; kind; status; orgKind; orgName; customerId: string | null; requesterName; phone: string | null; reason; createdAt: Date; createdBy; contract: { id: string; contractNo: string } | null; items: ReservationItem[] }`
  - `listReservations(kind: ReservationKind): Promise<ReservationRow[]>` (ใหม่ก่อน, ทุกสถานะ), `reservationsOfSegment(segmentId: string): Promise<ReservationRow[]>`, `reservationsOfDevice(deviceId: string): Promise<ReservationRow[]>` (เฉพาะ `OPEN`), `loadReservationOptions(): Promise<{ customers: { id: string; companyName: string }[] }>`, `type ReservedPort = { deviceId; portNo; deviceName; siteName; reservationId; orgName; customerId: string | null }`, `loadOpenReservedPorts(): Promise<ReservedPort[]>`
  - `CoreCell.id: string | null` (id ของ `CoreAssignment`; null = core ไม่มีแถวในฐานข้อมูล) และ `CoreCell.reservation: { id: string; orgName: string; requesterName: string; phone: string | null; reason: string } | null`
- Produces (`actions.ts`, `"use server"`, export `type FormState = { ok?: boolean; errors?: FieldErrors; message?: string }`; ทุก action ตรวจ `canReserve(user.role)` ก่อน — ไม่ผ่าน → `{ message: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — การจองทำได้เฉพาะ กบท. และ กบข./กดส." }`; ทุกตัวห่อ `auditedTransaction({ ...actor, reason }, …)` แล้ว `refresh()` เมื่อสำเร็จ):
  - `createCoreReservation(segmentId: string, _prev: FormState, fd: FormData): Promise<FormState>` — `fd.cores` ผ่าน `parseCoreNumbers`
  - `createPortReservation(deviceId: string, _prev: FormState, fd: FormData): Promise<FormState>` — `fd.ports`
  - `updateReservation(id: string, _prev: FormState, fd: FormData): Promise<FormState>`
  - `cancelReservation(id: string): Promise<FormState>`
  - `releaseReservationItem(reservationId: string, itemId: string): Promise<FormState>`
  - `moveReservedCore(segmentId: string, from: number, _prev: FormState, fd: FormData): Promise<FormState>` — `fd.to`
  - `bindReservedPort(lineId: string, deviceId: string, portNo: number): Promise<FormState>` — ใช้ `lineContext(lineId)` จาก `@/lib/bandwidth/load-circuits` (ไม่พบ → "ไม่พบวงจรนี้ อาจถูกแก้ไขสัญญาไปแล้ว")

- [ ] **Step 1: Write failing int test** (`load.int.test.ts`): สร้างการจอง core ในเส้นทางตัวอย่างใน tx → `listReservations("FIBER")` มีแถวใหม่ `status OPEN`, `items[0].label` ขึ้นต้น `core 5 ·`, `href` ตรงเส้นทาง; การจอง port อยู่ใน `listReservations("BANDWIDTH")` ไม่ปนกับ FIBER; `reservationsOfSegment` ไม่คืนการจองของเส้นทางอื่น; `loadOpenReservedPorts()` มี port ที่จองแต่ไม่มี port ที่ผูกสัญญาแล้ว
- [ ] **Step 2: Run** — Expected: FAIL
- [ ] **Step 3: Implement** `load.ts`, อัปเดต `getSegment`/`SegmentDetail` (เพิ่ม `reservations`) และสร้าง `CoreCell.reservation` ทั้งใน `fiber/load.ts` และ `contracts/load-cores.ts` (รวม default cell); เขียน actions ตาม Interfaces
- [ ] **Step 4: Run** `npx vitest run src/lib/reservations && npx tsc --noEmit -p .` — Expected: PASS
- [ ] **Step 5: Commit** — "feat(reservations): load + server actions (สิทธิ์ กบท./กบข./กดส.)"

---

### Task 8: UI ร่วม — ฟอร์มจอง การ์ด แผงรายการ

**Files:**
- Create: `src/components/reservations/reservation-form.tsx`, `reservation-card.tsx`, `reservations-panel.tsx`, `reservations-button.tsx`

**Interfaces:**
- Consumes: Task 7 (`ReservationRow`, actions), `SidePanel`/`panelBody`/`panelFooter`/`keepValues` (`@/components/fiber/side-panel`), `Field`/`fieldProps`/`FormMessage`/`inputCls` (`@/components/customers/form-bits`), `ConfirmDelete` (`@/components/customers/confirm-delete`)
- Produces:
  - `ReservationForm({ action, customers, initial?, itemsText, submitLabel, onDone }: { action: (prev: FormState, fd: FormData) => Promise<FormState>; customers: { id: string; companyName: string }[]; initial?: Partial<ReservationInput>; itemsText?: string; submitLabel: string; onDone: () => void })` — ฟิลด์: `requesterName`, `phone`, `orgKind` (radio ภายใน/ภายนอก), `customerId` (select "ไม่ใช่คู่สัญญาเดิม — พิมพ์ชื่อเอง" + รายชื่อคู่สัญญา; แสดงเมื่อภายนอก), `orgName` (ปิดเมื่อเลือกคู่สัญญา), `reason`; ใช้ `keepValues` + `useActionState`; ปิดแผงเมื่อ `state.ok`
  - `ReservationCard({ row, customers, canEdit }: { row: ReservationRow; customers: …; canEdit: boolean })` — แสดงหน่วยงาน/ผู้ขอ/เบอร์/เหตุผล/ป้ายสถานะ (`RESERVATION_STATUS_LABEL`)/สัญญาที่ผูก (ลิงก์ `/contracts/<id>`)/รายการ (ลิงก์ `href`; ปุ่ม "ปล่อย" ต่อรายการที่ `open` ผ่าน `releaseReservationItem`); เมื่อ `canEdit` และ `status = OPEN`: ปุ่ม "แก้รายละเอียด" (เปิด `ReservationForm` ใน `SidePanel` ด้วย `updateReservation.bind(null, id)`) และ "ยกเลิกการจอง" (`ConfirmDelete` + `cancelReservation`)
  - `OpenReservationsSection({ rows, customers, canEdit, title }: …)` — หัวข้อ "จองรอผูกสัญญา n รายการ" + การ์ดของ `status = OPEN`; ไม่มีแถว → คืน `null`
  - `ReservationsPanel({ kind, rows, customers, canEdit }: { kind: ReservationKind; rows: ReservationRow[]; customers: …; canEdit: boolean })` — ปุ่ม outline "การจอง (n)" (n = จำนวน `OPEN`) เปิด `SidePanel` หัวข้อ "การจอง{Fiber|Bandwidth}"; select กรองสถานะ (ค่าเริ่มต้น "รอผูกสัญญา"; ตัวเลือก ทั้งหมด/รอผูกสัญญา/ผูกสัญญาแล้ว/ยกเลิก); เปิดอัตโนมัติเมื่อ `useSearchParams().get("reservations") === "1"` ตอน mount
  - `ReservationsButton({ kind }: { kind: ReservationKind })` — server component (`await connection()`): โหลด `listReservations(kind)` + `loadReservationOptions()` + บทบาทผู้ใช้ (`canEdit = canReserve(user.role)`) แล้ว render `ReservationsPanel`

- [ ] **Step 1: Implement** 4 ไฟล์ตาม Interfaces (ปุ่ม/ช่องใช้ `buttonVariants`, สีตาม token; touch target ≥ 44px เหมือนฟอร์มอื่นในแผงข้าง)
- [ ] **Step 2: Run** `npx tsc --noEmit -p . && npx eslint src/components/reservations` — Expected: ไม่มี error
- [ ] **Step 3: Commit** — "feat(reservations): ฟอร์มจอง การ์ด แผงรายการ (ใช้ร่วม Fiber/Bandwidth)"

---

### Task 9: UI Fiber

**Files:**
- Modify: `src/components/fiber/core-grid.tsx`, `src/components/fiber/line-cores.tsx` (`AssignForm`), `src/app/(app)/fiber/page.tsx`, `src/app/(app)/fiber/[id]/page.tsx`

**Interfaces:**
- Consumes: Tasks 7–8 (`CoreCell.reservation`, `createCoreReservation`, `moveReservedCore`, `releaseReservationItem`, `ReservationForm`, `OpenReservationsSection`, `ReservationsButton`)
- Produces: `CoreGrid` รับ prop ใหม่ `canReserve: boolean` และ `customers`; `AssignForm`/ช่อง core `RESERVED` เลือกได้

- [ ] **Step 1: `CoreGrid`** — เมื่อ `canReserve`: ปุ่ม "เลือกจองหลาย core" สลับโหมดเลือก; โหมดเลือก: กดได้เฉพาะ core `FREE` ที่ไม่ผูกสัญญา (สลับเลือก, ไฮไลต์), แถบล่าง "จอง n core" เปิด `SidePanel` พร้อม `ReservationForm` (`action = createCoreReservation.bind(null, segmentId)` ส่ง `cores` เป็น hidden "5,6"), ปิดแผงและออกจากโหมดเมื่อสำเร็จ
- [ ] **Step 2: `CorePanel`** — core `RESERVED` ที่มี `reservation`: แสดง หน่วยงาน/ผู้ขอ/เบอร์/เหตุผล; เมื่อ `canReserve` มีฟอร์ม "ย้ายไป core" (select จาก core ว่าง → `moveReservedCore.bind(null, segmentId, cell.number)`) และปุ่ม "ปล่อย core นี้" (`releaseReservationItem(reservation.id, cell.id!)`); ซ่อนฟอร์ม "กำหนดสถานะ" ของ core ที่มี `reservation`; ข้อความอธิบายท้ายฟอร์มสถานะแก้ไม่ให้พูดถึงการจองอีก
- [ ] **Step 3: `AssignForm`** — `selectable` รวม `c.status === "RESERVED" && !c.holder`; ช่องที่จองแสดงใช้สี `CORE_CELL.RESERVED` + `aria-label`/`title` "core N — จอง: <หน่วยงาน>"; เมื่อเลือกช่องที่จองและ `reservation.orgName` ต่างจากบริษัทของรายการ แสดงข้อความเตือนใต้ตัวนับ (ผูกได้)
- [ ] **Step 4: หน้า** — `/fiber/page.tsx`: เพิ่ม `<Suspense fallback={null}><ReservationsButton kind="FIBER" /></Suspense>` ใน `actions` ข้าง `AddButton`; `/fiber/[id]/page.tsx`: ส่ง `canReserve={isKbt || isTech}` (ตัวแปรที่ลบแล้วถูกปิดอยู่แล้ว) และ `customers` ให้ `CoreGrid`, แสดง `OpenReservationsSection` ของ `s.reservations` ในการ์ด core เหนือ `LineCoresPanel`
- [ ] **Step 5: ตรวจในเบราว์เซอร์** (build prod: `fiberdata-prod` :3005 หรือ dev ที่ restart แล้ว): เข้า `/fiber/<id>` → โหมดเลือกหลาย core → จอง core 2 ตัวด้วยข้อมูลตัวอย่าง (ชัดว่าเป็นตัวอย่าง) → core เป็นสีจอง + การ์ด "จองรอผูกสัญญา" ขึ้น → ย้ายเลข → ปุ่ม "การจอง (1)" ที่ `/fiber` เปิดแผงเห็นการจอง → ปล่อยครบแล้วหายจาก "รอผูกสัญญา"; ลบข้อมูลทดสอบที่สร้างทิ้ง (ปล่อย/ยกเลิก); Expected: ไม่มี error ใน console/logs
- [ ] **Step 6: Run** `npx tsc --noEmit -p . && npx eslint src/components/fiber "src/app/(app)/fiber" && npx vitest run` — Expected: PASS
- [ ] **Step 7: Commit** — "feat(reservations): หน้า Fiber — จองหลาย core ย้าย/ปล่อย ผูกสัญญาจากแผงระบุเลข และปุ่มการจอง"

---

### Task 10: UI Bandwidth

**Files:**
- Modify: `src/components/bandwidth/port-grid.tsx`, `src/components/bandwidth/circuit-ports.tsx`, `src/components/bandwidth/circuit-list.tsx` (ตัวรวม/KPI ที่ใช้ `used`), `src/app/(app)/bandwidth/page.tsx`, `src/app/(app)/bandwidth/devices/[id]/page.tsx`, `src/app/(app)/bandwidth/circuits/[id]/page.tsx`

**Interfaces:**
- Consumes: Task 5 (`PortRow.reservation`, `PortCounts.reserved`, `loadDeviceTotals().reserved`, `ReservedPort`), Tasks 7–8 (`createPortReservation`, `bindReservedPort`, `releaseReservationItem`, `ReservationForm`, `OpenReservationsSection`, `ReservationsButton`)
- Produces: `PortGrid` รับ `canReserve` และ `customers`; `CircuitPorts` รับ `reserved: ReservedPort[]`

- [ ] **Step 1: `PortGrid`** — เหมือน core: โหมดเลือกหลาย port ว่าง → ฟอร์มจอง (`createPortReservation.bind(null, device.id)` ส่ง `ports`); ช่องที่จองใช้สี `PORT_CELL.RESERVED` แสดงหน่วยงาน; legend เพิ่ม "จอง n"; `PortPanel` ของ port ที่มี `reservation` และ `contract` ว่าง: แสดงรายละเอียดการจอง + "ย้าย port" (ใช้ `movePort` เดิม) + "ปล่อย" แทนฟอร์มกำหนดผู้ใช้งาน
- [ ] **Step 2: `CircuitPorts`** — เพิ่มส่วน "ใช้ port ที่จองไว้" ในแผงเพิ่ม port: รายการ `reserved` (เน้นรายการที่ `customerId` ตรงกับคู่สัญญาของวงจร; ที่ต่างหน่วยงานแสดงคำเตือน) กดเลือกแล้วเรียก `bindReservedPort(lineId, deviceId, portNo)`; port ที่ผูกสำเร็จขึ้นในรายการ port ของวงจร
- [ ] **Step 3: หน้า** — `/bandwidth/page.tsx`: `ReservationsButton kind="BANDWIDTH"` ข้าง `AddButton`; หน้าอุปกรณ์/วงจร: โหลด `reservationsOfDevice` / `loadOpenReservedPorts` แล้วส่งเข้า component; KPI/ตัวรวมแยก "จอง" จาก "ใช้อยู่"
- [ ] **Step 4: ตรวจในเบราว์เซอร์**: อุปกรณ์ตัวอย่าง → จอง port 2 ตัวด้วยข้อมูลตัวอย่าง → ช่องเป็นสีจอง ตัวเลข "จอง" ขึ้น "ใช้อยู่" ไม่เพิ่ม → ไปหน้าวงจรของสัญญา → "ใช้ port ที่จองไว้" → port ผูกวงจร การจองเป็น "ผูกสัญญาแล้ว" ใน `/bandwidth` แผงการจอง; ล้างข้อมูลทดสอบ; Expected: ไม่มี error
- [ ] **Step 5: Run** `npx tsc --noEmit -p . && npx eslint src/components/bandwidth "src/app/(app)/bandwidth" && npx vitest run` — Expected: PASS
- [ ] **Step 6: Commit** — "feat(reservations): หน้า Bandwidth — จอง port ผูกกับวงจร และปุ่มการจอง"

---

### Task 11: เอกสาร + ตรวจรวม

**Files:**
- Modify: `docs/REQUIREMENTS.md`, `docs/PLAN.md`, `AGENTS.md`

- [ ] **Step 1: `docs/REQUIREMENTS.md`** — §2 แถว 27 แยกเป็น: "กำหนดสถานะ core รายแกน (ว่าง/กฟภ.ใช้เอง/ชำรุด)" = ✓ ดู ดู และ "จอง/ย้าย/ยกเลิกการจอง core และ port" = ✓ ✓ ดู; §3 เพิ่ม `Reservation` (ฟิลด์ตาม Task 1, `status` คำนวณจากรายการ, 1 การจอง = core หรือ port อย่างใดอย่างหนึ่ง) และหมายเหตุใต้ `CoreAssignment` ว่า `RESERVED` มี `reservationId`; §7 หน้าตา: ปุ่ม "การจอง (n)" ใน `/fiber` และ `/bandwidth`; §9 แจ้งเตือน: จอง → กบท. (TECH จอง) / กบข.+กดส. (กบท. จอง)
- [ ] **Step 2: `docs/PLAN.md`** — เพิ่มหัวข้อ "E. การจอง core/port" ตารางขั้น (Task 1–11) สถานะจริง + branch `feat/reservations`; `AGENTS.md` ส่วน "Agent notes" บันทึก: การตัดสินใจหลัก (สถานะการจองคำนวณจากรายการ, `FREED_CORE`, ผูกสัญญาด้วยเลขเดิม, org ไม่ตรง = เตือนแต่ผูกได้), ข้อควรรู้ (ผู้ใช้ล็อกอินเป็น KBT ตายตัว — ฝั่ง TECH ตรวจด้วย int test, dev server ต้อง restart หลัง generate), ที่ยังไม่ทำ (หมดอายุการจอง, มุมมองรวม Fiber+Bandwidth, backfill core RESERVED แบบเดิม)
- [ ] **Step 3: ตรวจรวม** `npx tsc --noEmit -p . && npx eslint . && npx vitest run && npm run build` — Expected: ผ่านทั้งหมด; รายงานผู้ใช้ว่าอะไรตรวจในเบราว์เซอร์ (บทบาท KBT) และอะไรตรวจด้วย int test เท่านั้น (บทบาท TECH)
- [ ] **Step 4: Commit** — "docs(reservations): REQUIREMENTS §2/§3/§7/§9 + PLAN + Agent notes"
