# บันทึก "หน่วยงานภายนอกใช้อยู่" (พบการใช้งานอยู่แล้ว) — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** เจ้าหน้าที่บันทึกว่าหน่วยงานภายนอกใช้ core/port อยู่แล้ว (ยังไม่มีสัญญา) → core/port ขึ้น "ใช้งาน" ทันที เข้าแท็บ "รอผูกสัญญา" ให้ กบท. ผูกสัญญาทีหลัง; แผงระบุเลข core ของสัญญามีป้าย "ของคู่สัญญานี้"

**Architecture:** ใช้ `Reservation` เดิม เพิ่ม `observed Boolean`; ใบ observed ถูกสร้างยืนยันแล้ว (`confirmedAt` ตั้งตอนสร้าง) ด้วยการยึด core/port แบบมีเงื่อนไขเดิม (core `IN_USE` ไม่มีรายการบริการ + `reservationId`); ที่เหลือ (ผูกสัญญา, ยกเลิก, แนบไฟล์, คำแนะนำ) ใช้ทางเดิมของใบที่ยืนยันแล้ว

**Tech Stack:** Next.js 16 server actions, Prisma 7 (migration SQL เขียนมือ), PostgreSQL, Vitest (int test แบบ rollback), Tailwind

**Spec:** `docs/superpowers/specs/2026-11-30-observed-usage-design.md` (อนุมัติแล้ว) — อ่านคู่กับ `docs/superpowers/specs/2026-11-30-reservation-confirmation-design.md`

## Global Constraints

- ทำใน worktree `D:\Fiberdata-reservations` branch `feat/reservations` (PR #12 เปิดอยู่); **ห้าม push/merge/switch branch**; commit แยกต่อ task ข้อความไทยละเอียด ปิดด้วยบรรทัด `Co-Authored-By` ตาม attribution ใน session
- ทุกการเขียนอยู่ใน `auditedTransaction` (action ผ่าน `run()` ใน `reservations/actions.ts`); ฟังก์ชัน lib รับ `tx: TX`
- รับเฉพาะ `orgKind = EXTERNAL`; ผู้บันทึก `KBT`/`TECH` (`canReserve`); ใบ observed ไม่ผ่านขั้น กบข. ยืนยัน (สร้างยืนยันแล้ว `confirmedBy` = ผู้บันทึก)
- การยึด core/port ต้องแบบมีเงื่อนไข ได้ count ไม่ครบ = โยน `ReservationConflict` (ห้ามเปลี่ยนเป็น `return { message }`); สถานะใบคำนวณที่ `syncReservationsTx` เท่านั้น
- UI ภาษาไทย (sentence case, ปุ่มขึ้นต้นด้วยกริยา); touch target ≥ 44px
- ตรวจทุก task: `npx tsc --noEmit`, `npx eslint .`, `npx vitest run <ไฟล์ที่แตะ>`; task สุดท้ายรันทั้งชุด + `npm run build`; migration ใช้ `npx prisma migrate deploy && npx prisma generate` แล้ว `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` ต้องไม่มีส่วนต่าง (ถ้า Postgres ไม่รัน: `scripts/db-start.ps1`)
- แก้ไฟล์ด้วย Edit tool หรือสคริปต์ node ที่เทียบสตริงแบบ replace ตรงตัว; อย่าลบไฟล์นอกโปรเจกต์; เทสต์ฐานข้อมูลใช้รูปแบบ `rolledBack` เดิมและข้อมูลตัวอย่างมีคำว่า "(ตัวอย่าง)"

## Review Focus

1. บันทึกด้วยหน่วยงานภายใน (`INTERNAL`) → ถูกปฏิเสธ ไม่มี core/port เปลี่ยน (Task 1)
2. core ถูก tx อื่นแย่งไประหว่างอ่านกับเขียน → `ReservationConflict` ย้อนทั้ง tx ไม่เกิดใบ (Task 1)
3. บันทึกบน core/port ที่ไม่ว่าง (รอยืนยัน/ผูกสัญญาแล้ว/ชำรุด) → "core N ไม่ว่าง" ไม่เขียนทับ (Task 1)
4. ยกเลิกใบ observed ที่ core บางแกนผูกสัญญาไปแล้ว → คืนเฉพาะแกนที่ไม่ผูก (Task 1 — ใช้ทางเดิม)
5. บันทึก 1 ครั้งต้องแจ้งเตือนอีกฝ่าย **1 รายการ** ไม่มี `CORE_CHANGED` ราย core ซ้ำ และไม่มีแจ้งยืนยัน/ไม่รับ (Task 2)

---

### Task 1: สคีมา + สร้างใบ observed (lib) + ข้อความสถานะ

**Files:**
- Modify: `prisma/schema.prisma` (model `Reservation`), `src/lib/reservations/save.ts` (`createCoreReservationTx`, `createPortReservationTx`), `src/lib/reservations/load.ts` (`ReservationRow`), `src/lib/reservations/labels.ts`
- Create: `prisma/migrations/20261130150000_reservation_observed/migration.sql`, `src/lib/reservations/labels.test.ts`
- Test: `src/lib/reservations/save.int.test.ts`, `src/lib/reservations/load.int.test.ts`, `src/lib/reservations/bind.int.test.ts`

**Interfaces:**
- Produces:
  - `Reservation.observed: boolean` (default false)
  - `createCoreReservationTx(tx, segmentId, numbers, input, actor, opts?: { observed?: boolean })` และ `createPortReservationTx(tx, deviceId, numbers, input, actor, opts?: { observed?: boolean })` — คืน `Saved<{ id: string }>` เหมือนเดิม; เมื่อ `opts.observed`: `input.orgKind !== "EXTERNAL"` → `{ errors: { orgKind: "บันทึกการใช้งานได้เฉพาะหน่วยงานภายนอก" } }` (ไม่เขียนอะไร); ใบสร้างด้วย `observed: true, confirmedAt: new Date(), confirmedBy: actor`; core ยึดเป็น `IN_USE` (คง `reservationId`, `statusReason` = เหตุผล, `usedBy` = ชื่อหน่วยงาน, ไม่มี `serviceLineItemId`); port สร้างแถวเหมือนจอง; จบด้วย `syncReservationsTx` ให้ใบเป็น `CONFIRMED`
  - `ReservationRow.observed: boolean` (จาก `listReservations` ฯลฯ)
  - `reservationStatusText(r: { status: ReservationStatus; orgKind: ReservationOrgKind; observed: boolean }): string` ใน `labels.ts`: `CONFIRMED` + `EXTERNAL` + observed → "ใช้อยู่แล้ว · รอผูกสัญญา"; `CONFIRMED` + `EXTERNAL` + ไม่ observed → "ยืนยันแล้ว · รอผูกสัญญา"; อื่น ๆ → `RESERVATION_STATUS_LABEL[status]`

- [ ] **Step 1: เขียนเทสต์ที่ล้มก่อน** — `labels.test.ts`: ข้อความทั้งสามกรณีข้างบน + `OPEN`/`LINKED`/`CANCELLED`/`CONFIRMED` ภายในใช้ป้ายพื้นฐาน. `save.int.test.ts` (ใช้ `setup`/`reserve`/`staleTx`/`inSavepoint`/`rolledBack` เดิม): (a) observed core 2 แกน → core `IN_USE` ไม่มี `serviceLineItemId`, `reservationId`/`usedBy`/`statusReason` ถูกต้อง, ใบ `CONFIRMED` + `observed: true` + `confirmedBy` = ผู้บันทึก; (b) `INTERNAL` + observed → `errors.orgKind` และ core ไม่เปลี่ยน, ไม่เกิดใบ (Review Focus 1); (c) core ไม่ว่าง (รอยืนยัน/`FAULTY`/ผูกสัญญา) → `errors.cores` "core N ไม่ว่าง" ไม่เขียนทับ (Focus 3); (d) race: อ่านได้ว่าง (stale snapshot) แต่จริงถูกยึดแล้ว → `ReservationConflict` ใบไม่ถูกสร้าง (Focus 2); (e) observed port → แถวคงอยู่ owner `OTHER`/`CUSTOMER` มี `reservationId`, ใบ `CONFIRMED`; (f) ยกเลิกใบ observed ที่ core 1 ใน 3 ผูกสัญญาไปแล้ว → คืนเฉพาะ 2 แกน ใบ `LINKED` (Focus 4 — ทางเดิม ยืนยันว่า observed ไม่ทำให้พัง). `load.int.test.ts`: แถว `observed: true` ของใบ observed และ `false` ของใบจอง; `lineSuggestions` แนะนำใบ observed ที่เลือกคู่สัญญาเดิมได้ (status `CONFIRMED`). `bind.int.test.ts`: สัญญาผูก core ของใบ observed ผ่าน `assignLineCoresTx` → core `IN_USE` + สัญญา ใบ `LINKED`
- [ ] **Step 2: รันให้เห็นว่าล้ม** `npx vitest run src/lib/reservations` — Expected: FAIL (`observed` ยังไม่มี / `reservationStatusText` ไม่มี)
- [ ] **Step 3: สคีมา + migration** — `Reservation` เพิ่ม `observed Boolean @default(false)` (คอมเมนต์ "พบว่าหน่วยงานภายนอกใช้อยู่แล้ว — บันทึกเป็นใบที่ยืนยันแล้วทันที"); migration `ALTER TABLE "Reservation" ADD COLUMN "observed" BOOLEAN NOT NULL DEFAULT false;`; `migrate deploy`, `generate`, `migrate diff` ไม่มีส่วนต่าง
- [ ] **Step 4: implement** — สองฟังก์ชันสร้างใบรับ `opts` (ค่าเริ่มต้น `{}`); observed ตั้งค่าตามบล็อก Interfaces; การยึด core ใช้ `updateMany` เงื่อนไขเดิม (`CLAIMABLE`) แต่ `data.status` = `"IN_USE"`; เรียก `syncReservationsTx(tx, [r.id])` ท้ายฟังก์ชันเมื่อ observed; `load.ts` เพิ่ม `observed: true` ใน `rowSelect` และ `ReservationRow`; `labels.ts` เพิ่ม `reservationStatusText`
- [ ] **Step 5: รันให้ผ่าน** `npx vitest run src/lib/reservations src/lib/fiber src/lib/bandwidth src/lib/contracts`; `tsc` (แทนที่ `statusText` ใน `reservation-card.tsx` ยังไม่ต้อง — Task 4); `eslint`
- [ ] **Step 6: Commit** `feat(reservations): บันทึกหน่วยงานภายนอกใช้อยู่แล้ว (observed) ที่ชั้น lib`

---

### Task 2: การแจ้งเตือนของใบ observed

**Files:**
- Modify: `src/lib/notifications/rules.ts`
- Test: `src/lib/notifications/rules.test.ts`

**Interfaces:**
- Consumes: Task 1 (`Reservation.observed` ปรากฏใน `after` ของ ChangeEvent)

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — สร้างใบ `{ observed: true, status: "CONFIRMED", confirmedAt: ... }` โดย `KBT` → แจ้ง `KBK` และ `KDS` อย่างละ 1 ข้อความ "กบท. บันทึกว่า {หน่วยงาน (ผู้ติดต่อ)} ใช้ {core Fiber|port Bandwidth} อยู่แล้ว — รอผูกสัญญา" type `RESERVATION_CREATED` พร้อม `href` เดิม; โดย `TECH` → แจ้ง `KBT` 1 รายการ "กบข./กดส. บันทึกว่า … ใช้ … อยู่แล้ว — รอผูกสัญญา"; ใบ observed ไม่ส่ง `RESERVATION_CONFIRMED` ใด ๆ (op create ครั้งเดียว); `CoreAssignment` FREE→`IN_USE` + `reservationId` + ไม่มี `serviceLineItemId` ภายใต้ผู้ใช้ `KBT` → ไม่แจ้ง `CORE_CHANGED` (Review Focus 5); core ที่ผูกสัญญา (หลังเปลี่ยนมี `serviceLineItemId`) และ core ที่ตั้งสถานะปกติยังแจ้งตามเดิม
- [ ] **Step 2: รันให้ล้ม** `npx vitest run src/lib/notifications`
- [ ] **Step 3: implement** — ใน `case "Reservation"` ตอน `op === "create"` ถ้า `row.observed` ใช้ข้อความ observed ตามบทบาทผู้บันทึก (ผู้รับเหมือนกรณีจองเดิม: `KBT` สร้าง → `toTech`, อื่น → `KBT`); ใน `case "CoreAssignment"` เพิ่มเงื่อนไขงดเมื่อ **หลังเปลี่ยน** ถูกใบถืออยู่: `row.reservationId && !row.serviceLineItemId && (row.status === "RESERVED" || row.status === "IN_USE")`
- [ ] **Step 4: รันให้ผ่าน** + `tsc` + `eslint`; ชุด `src/lib/notifications` ทั้งหมดต้องยังผ่าน (กรณีเดิมของการจอง/ยืนยัน)
- [ ] **Step 5: Commit** `feat(reservations): แจ้งเตือนการบันทึกการใช้งานอยู่แล้ว และงดแจ้งราย core ซ้ำ`

---

### Task 3: Server actions

**Files:**
- Modify: `src/app/(app)/reservations/actions.ts`

**Interfaces:**
- Consumes: Task 1 (`createCoreReservationTx`/`createPortReservationTx` พร้อม `opts`)
- Produces:
  - `createObservedCoreUsage(segmentId: string, _prev: FormState, fd: FormData): Promise<FormState>` — ฟิลด์ `cores` (เลขเดียว), อ่านฟอร์มผ่าน `parseReservation` เหมือนจอง; เหตุผล audit "บันทึกหน่วยงานภายนอกใช้ core {เลข} อยู่"
  - `createObservedPortUsage(deviceId: string, _prev: FormState, fd: FormData): Promise<FormState>` — ฟิลด์ `ports`; เหตุผล audit "บันทึกหน่วยงานภายนอกใช้ port {เลข} อยู่"
  - ทั้งสองใช้ `createWithFiles` (แนบหลักฐานหลายไฟล์ได้) และสิทธิ์ `reserver()` (`KBT`/`TECH`)

- [ ] **Step 1:** เขียนสอง action โดยแตกจาก `createCoreReservation`/`createPortReservation` (เปลี่ยนเฉพาะ `opts: { observed: true }` และข้อความ audit; `createWithFiles` ส่ง `opts` ต่อให้ฟังก์ชัน create — ปรับลายเซ็น callback ถ้าจำเป็น)
- [ ] **Step 2:** `tsc` + `eslint` + `npx vitest run src/lib/reservations` ผ่าน (action ผูก `getCurrentUser` จึงตรวจพฤติกรรมจริงใน Task 6)
- [ ] **Step 3: Commit** `feat(reservations): action บันทึกหน่วยงานภายนอกใช้ core/port อยู่`

---

### Task 4: UI — ตัวเลือกในแผง core/port, ฟอร์ม, ป้ายสถานะ

**Files:**
- Modify: `src/components/reservations/reservation-form.tsx`, `src/components/reservations/reservation-card.tsx`, `src/components/reservations/reservations-panel.tsx`, `src/components/fiber/core-grid.tsx`, `src/components/bandwidth/port-grid.tsx`

**Interfaces:**
- Consumes: Task 1 (`ReservationRow.observed`, `reservationStatusText`), Task 3 (actions)
- Produces: `ReservationForm` รับพร็อพ `observed?: boolean` — เมื่อเปิด: ซ่อนตัวเลือกภายใน/ภายนอกและส่ง `orgKind=EXTERNAL` ผ่าน hidden input, ป้ายชื่อ "ชื่อผู้ติดต่อ" (แทน "ชื่อผู้ขอจอง"), "รายละเอียดที่พบ" (แทน "เหตุผลการจอง"), หัวข้อหน่วยงาน "หน่วยงานภายนอกที่ใช้อยู่", ฟิลด์แนบเอกสารขึ้นต้น "หลักฐานแนบ (ไม่บังคับ)"

- [ ] **Step 1: `ReservationForm`** — เพิ่มพร็อพ `observed` ตามบล็อก Interfaces (state `orgKind` เริ่มที่ `"EXTERNAL"` เมื่อ observed)
- [ ] **Step 2: แผง core** (`CorePanel` ใน `core-grid.tsx`) — เพิ่มค่า `"OBSERVED"` ในสถานะที่เลือกได้ (ข้าง `"RESERVE"`) เฉพาะ core ว่าง (`reservable`); ป้าย "หน่วยงานภายนอกใช้อยู่"; เลือกแล้วแสดง `ReservationForm` (`observed`, `action={createObservedCoreUsage.bind(null, segmentId)}`, hidden `cores`=เลข core, `submitLabel="บันทึกการใช้งาน"`, `itemsText` = "บันทึกว่า core N มีหน่วยงานภายนอกใช้อยู่", header = ข้อมูล core + ตัวเลือกสถานะ เหมือนโหมดจอง); แก้ข้อความอธิบายใต้ตัวเลือกให้ตรงความจริง ("ใช้งาน" ตั้งจากสัญญา หรือบันทึกด้วย "หน่วยงานภายนอกใช้อยู่"; "รอระบุ" มาจากรายการบริการในสัญญา)
- [ ] **Step 3: แผง port** (`PortPanel`/`FreeModeChoice` ใน `port-grid.tsx`) — โหมดเป็น `"use" | "reserve" | "observed"` ตัวเลือกที่สาม "หน่วยงานภายนอกใช้อยู่" (จัดกริด 3 ช่องบนจอเล็กให้ไม่ล้น) เปิด `ReservationForm` แบบ observed ด้วย `createObservedPortUsage.bind(null, device.id)` hidden `ports`
- [ ] **Step 4: ป้ายและรายการ** — ย้าย `statusText` ใน `reservation-card.tsx` ไปใช้ `reservationStatusText` (ส่ง `observed`), ใบ observed แสดงข้อความ "บันทึกการใช้งานเมื่อ {เวลา} โดย {ผู้บันทึก}" แทน "กบข./กดส. ยืนยันแล้วเมื่อ …", ปุ่มยกเลิกเขียน "ยกเลิกการบันทึก" (คำอธิบาย/ปุ่มยืนยันในกล่อง: "ยกเลิกการบันทึกนี้?", "ยืนยันยกเลิกการบันทึก") แทน "ยกเลิกการจอง" เมื่อ observed; `reservations-panel.tsx` ป้ายในรายการ (`StatusBadge`) ตามข้อความใหม่โดยแท็บ "รอผูกสัญญา" รวมใบ observed อยู่แล้ว (status `CONFIRMED` + ภายนอก)
- [ ] **Step 5:** `tsc` + `eslint` ผ่าน
- [ ] **Step 6: Commit** `feat(reservations): ตัวเลือก "หน่วยงานภายนอกใช้อยู่" ในแผง core/port และป้ายสถานะ`

---

### Task 5: ป้าย "ของคู่สัญญานี้" ในแผงระบุเลข core

**Files:**
- Modify: `src/components/fiber/line-cores.tsx` (`AssignForm`)
- Create: `src/lib/fiber/match.ts`
- Test: `src/lib/fiber/match.test.ts`

**Interfaces:**
- Produces: `isOwnHold(cell: { reservation: { orgName: string } | null }, companyName: string): boolean` ใน `src/lib/fiber/match.ts` — `true` เมื่อมี `reservation` และ `orgName` เท่ากับ `companyName` หลัง trim และยุบช่องว่างซ้ำ (shortcut: จับคู่ด้วยชื่อ ไม่ใช่รหัสคู่สัญญา — อัปเกรดเมื่อมี `customerId` ใน `CoreReservation`)

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — `isOwnHold`: ชื่อตรงกัน → true; ต่างช่องว่างซ้ำ/ขอบ → true; ชื่อต่าง → false; `reservation: null` → false
- [ ] **Step 2: รันให้ล้ม** `npx vitest run src/lib/fiber/match.test.ts`
- [ ] **Step 3: implement `isOwnHold`**; ใน `AssignForm` ช่อง core ที่ `claimableHeld(c) && isOwnHold(c, line.companyName)` มีจุดสีทอง (`absolute`, `size-2`, `bg-brand-gold`, ช่องเป็น `relative`) และ `aria-label` ต่อท้าย " — ของคู่สัญญานี้"; ใต้ตาราง (เฉพาะเมื่อมีอย่างน้อยหนึ่งช่อง) บรรทัดอธิบาย "● = core ที่จอง/ใช้อยู่ของ {companyName}"; ไม่เปลี่ยนการเลือกเริ่มต้นหรือกติกาเลือกได้
- [ ] **Step 4:** รันเทสต์ให้ผ่าน + `tsc` + `eslint`
- [ ] **Step 5: Commit** `feat(reservations): ป้าย "ของคู่สัญญานี้" บน core ที่จอง/ใช้อยู่ในแผงระบุเลข core`

---

### Task 6: เอกสาร + ตรวจทั้งชุด + ตรวจเบราว์เซอร์

**Files:**
- Modify: `docs/REQUIREMENTS.md` (§2 สิทธิ์บันทึกการใช้งาน, §3 ชนิดใบ "พบใช้งานอยู่แล้ว", §7 ป้าย/สถานะ), `docs/PLAN.md` (หัวข้อ E เพิ่มข้อ 16), `AGENTS.md` (Agent notes: การตัดสินใจหลัก, ข้อจำกัดของป้ายที่จับคู่ด้วยชื่อ, สิ่งที่ไม่ได้ตรวจ)

- [ ] **Step 1:** อัปเดตเอกสารให้ตรงกับที่ทำจริง
- [ ] **Step 2: ตรวจทั้งชุด** `npx tsc --noEmit`, `npx eslint .`, `npx vitest run` (ทั้งหมดผ่าน), `npm run build` (ผ่าน), `npx prisma migrate diff ... --exit-code` (ไม่มีส่วนต่าง)
- [ ] **Step 3: ตรวจเบราว์เซอร์ที่ :3011** (รันจาก worktree; ทดสอบทั้ง กบท. และ `DEV_AS_ROLE=TECH`): core ว่าง → "หน่วยงานภายนอกใช้อยู่" → เลือกคู่สัญญา (หรือพิมพ์ชื่อ) → บันทึก → core ขึ้น "ใช้งาน" ทันที, ใบอยู่แท็บ "รอผูกสัญญา" ป้าย "ใช้อยู่แล้ว · รอผูกสัญญา", กระดิ่งอีกฝ่ายได้ 1 รายการ; คำแนะนำ "ผูกด้วย core …" ขึ้นและเปิดแผงระบุเลข (ไม่ต้องกดบันทึกผูก); ป้ายจุดทองบน core ของคู่สัญญานั้น; ยกเลิกการบันทึก → core ว่าง; ฝั่ง port เทียบเท่า; เก็บกวาดข้อมูลทดสอบที่สร้างเอง **อย่าแตะใบตัวอย่าง "(ตัวอย่าง)" ที่ผู้ใช้ขอไว้และใบของผู้ใช้**
- [ ] **Step 4: Commit** `docs(reservations): บันทึกการบันทึกหน่วยงานภายนอกใช้อยู่ใน REQUIREMENTS/PLAN/AGENTS`
