# การยืนยันการจองโดย กบข. — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ใบจอง core/port (ทั้งของ กบท. และ กบข./กดส.) รอ **กบข./กดส. ยืนยัน** ก่อนเป็นสถานะใช้งานจริง — ยืนยันแล้วใบภายในกลายเป็น "กฟภ.ใช้เอง", ใบภายนอกเป็น "ใช้งาน" รอผูกสัญญา; "ไม่รับ" คืนว่างพร้อมเหตุผล

**Architecture:** เพิ่ม `confirmedAt/confirmedBy/decisionNote` ที่ `Reservation` + สถานะ `CONFIRMED`; core/port ยังถูกยึดตอนจองเหมือนเดิม (core `RESERVED` = รอยืนยัน); ยืนยัน = เปลี่ยนสถานะ core/port ใน tx เดียว; สถานะใบยังคำนวณที่ `syncReservationsTx` ที่เดียว; "core ที่ใบจองถืออยู่โดยไม่มีสัญญา" นิยามด้วย predicate ร่วม (`isHeldCore`) แล้วใช้ทั่ว lib/UI

**Tech Stack:** Next.js 16 server actions, Prisma 7 (migration SQL เขียนมือ + `migrate deploy` + `generate`), PostgreSQL, Vitest (int test แบบ rollback), Tailwind/lucide

**Spec:** `docs/superpowers/specs/2026-11-30-reservation-confirmation-design.md` (อนุมัติแล้ว) — อ่านคู่กับ `docs/superpowers/specs/2026-11-26-reservations-design.md`

## Global Constraints

- ทำงานใน worktree `D:\Fiberdata-reservations` branch `feat/reservations`; **ห้าม push/merge/switch branch**; commit แยกต่อ task ข้อความไทยละเอียด ปิดด้วยบรรทัด `Co-Authored-By` ตาม attribution ใน session ของคุณ
- ทุกการเขียนอยู่ใน `auditedTransaction` (action ผ่าน `run()` ใน `reservations/actions.ts`); ฟังก์ชัน lib รับ `tx: TX`
- ยืนยัน/ไม่รับ: **เฉพาะ role `TECH`** (ตรวจที่ action ด้วย `canConfirm`); สร้างใบ: `KBT`/`TECH` ทั้งคู่ได้ และ **ใบของทั้งสองบทบาทรอยืนยันเหมือนกัน (ไม่มี auto-confirm)**
- core `RESERVED` ที่มี `reservationId` (รอยืนยัน) **ห้ามถูกผูกสัญญา — server ปฏิเสธจริง** ไม่ใช่แค่ซ่อน UI; ย้ายเลขได้เฉพาะใบรอยืนยัน; "ไม่รับ" ต้องมีเหตุผล (ไม่ว่าง/ไม่ใช่ช่องว่างล้วน ≤ 500 ตัวอักษร)
- สถานะใบคำนวณที่ `syncReservationsTx` เท่านั้น; ทุกจุดคืน core ใช้ `FREED_CORE` + sync; การยึด/เปลี่ยนสถานะ core ใช้ `updateMany` แบบมีเงื่อนไข ได้ count ไม่ครบ = โยน `ReservationConflict` (ห้ามเปลี่ยนเป็น `return { message }` เพราะจะ commit แถวที่เขียนไปแล้ว)
- ไม่เขียนทับข้อมูลสัญญา; UI ภาษาไทย (sentence case, ปุ่มขึ้นต้นด้วยกริยา); touch target ≥ 44px
- ตรวจทุก task: `npx tsc --noEmit`, `npx eslint .`, `npx vitest run <ไฟล์ที่แตะ>`; task สุดท้ายรันทั้งชุด; migration ใช้ `npx prisma migrate deploy && npx prisma generate` (dev DB ใช้ร่วม — เพิ่มอย่างเดียว) แล้วตรวจ `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code`
- แก้ไฟล์ด้วย Edit tool (ไฟล์ส่วนใหญ่เป็น LF; ถ้าเจอ CRLF ให้คงของเดิม); อย่าลบไฟล์นอกโปรเจกต์
- เทสต์ฐานข้อมูลใช้รูปแบบ `rolledBack` ใน `*.int.test.ts` เดิม (ข้อมูลตัวอย่างมีคำว่า "(ตัวอย่าง)")

## Review Focus

1. กด "ยืนยัน" ซ้ำ/พร้อมกันสองครั้ง หรือยืนยันใบที่ยกเลิก/ผูกแล้ว → ครั้งที่สองได้ข้อความ ไม่เปลี่ยนสถานะซ้ำ (Task 2)
2. "ไม่รับ" ด้วยเหตุผลว่างหรือมีแต่ช่องว่าง → ถูกปฏิเสธ ไม่คืน core (Task 2, 6)
3. ระหว่างที่ กบข. ยืนยัน core ของใบถูกเปลี่ยนไปแล้ว (ไม่ใช่ `RESERVED` อีก) → `ReservationConflict` ย้อนทั้ง tx ใบยังรอยืนยัน (Task 2)
4. ยกเลิกใบภายนอกที่ยืนยันแล้ว ซึ่งมีบาง core ผูกสัญญาไปแล้ว → คืนเฉพาะ core ที่ยังไม่ผูก ไม่แตะ core ที่ผูกสัญญา (Task 2)
5. core ภายในที่ยืนยันแล้ว (`PEA_INTERNAL`, ล้าง `reservationId`) → กบท. ตั้งสถานะต่อได้ปกติ และไม่โผล่ในรายการจอง (Task 2, 5)

---

## File Structure

| ไฟล์ | หน้าที่ |
|---|---|
| `prisma/schema.prisma` + migration `20261130120000_reservation_confirmation` | ฟิลด์ยืนยันที่ `Reservation`, ค่า enum `CONFIRMED` |
| `src/lib/reservations/compute.ts` | `reservationStatus`, `canConfirm`, `isHeldCore`, `isPendingCore` (pure) |
| `src/lib/reservations/save.ts` | `confirmReservationTx`, `rejectReservationTx`, sync/guard ที่ปรับ |
| `src/lib/reservations/validate.ts` | `parseDecisionNote` |
| `src/lib/fiber/compute.ts`, `fiber/save.ts`, `contracts/save.ts` | ชุด core ที่สัญญา claim ได้ (`isClaimableCore`) |
| `src/lib/reservations/load.ts`, `lib/fiber/load.ts`, `lib/bandwidth/{load,count,load-points}.ts` | ข้อมูลยืนยันถึง UI, ตัวนับ port |
| `src/lib/notifications/rules.ts` | แจ้งเตือนรอยืนยัน/ยืนยัน/ไม่รับ, ขยายการงด `CORE_CHANGED` |
| `src/app/(app)/reservations/actions.ts` | `confirmReservation`, `rejectReservation` |
| `src/components/reservations/{reservations-panel,reservation-card,reservations-button}.tsx` | แท็บ/ปุ่ม/ป้ายใหม่ |
| `src/components/fiber/{core-grid,line-cores}.tsx`, `src/components/bandwidth/{port-grid,route-ports}.tsx` | แผง core/port, ตัวเลือกผูกสัญญา |
| `src/lib/auth.ts` | (Task 10) ตัวสลับ role เฉพาะ dev |
| `docs/REQUIREMENTS.md`, `docs/PLAN.md`, `AGENTS.md` | เอกสาร |

---

### Task 1: สคีมา + ฟังก์ชันคำนวณพื้นฐาน

**Files:**
- Modify: `prisma/schema.prisma` (model `Reservation`, enum `ReservationStatus`)
- Create: `prisma/migrations/20261130120000_reservation_confirmation/migration.sql`
- Modify: `src/lib/reservations/compute.ts`, `src/lib/reservations/labels.ts`
- Test: `src/lib/reservations/compute.test.ts`

**Interfaces:**
- Produces (ใน `compute.ts`):
  - `reservationStatus(c: { held: number; bound: number; confirmed: boolean; internal: boolean; current?: ReservationStatus }): ReservationStatus`
  - `canConfirm(role: string): boolean` — `true` เฉพาะ `"TECH"`
  - `isHeldCore(c: { status: CoreStatus; serviceLineItemId: string | null; reservationId: string | null }): boolean` — `reservationId != null && serviceLineItemId == null && status ∈ {RESERVED, IN_USE}` (core ที่ใบจองยังถืออยู่ ไม่มีสัญญา)
  - `isPendingCore(c: same): boolean` — `status === "RESERVED" && reservationId != null`
- Produces (`labels.ts`): `RESERVATION_STATUS_LABEL.CONFIRMED = "ยืนยันแล้ว"`

- [ ] **Step 1: เขียนเทสต์ที่ล้มก่อน** ใน `compute.test.ts` (แทนเทสต์ `reservationStatus` เดิมทั้งหมด): ตารางกรณี — `held>0,confirmed=false`→`OPEN`; `held>0,confirmed=true`→`CONFIRMED`; `held=0,bound>0`→`LINKED`; `held=0,bound=0,current=LINKED`→`LINKED`; ภายใน `confirmed=true,held=0`→`CONFIRMED`; ภายนอก `confirmed=true,held=0,bound=0`→`CANCELLED` (ยกเลิกหลังยืนยัน); ไม่ยืนยัน `held=0`→`CANCELLED`; `held>0,bound>0,confirmed=true`→`CONFIRMED`. เทสต์ `canConfirm` (`TECH` true; `KBT`,`EXEC` false) และ `isHeldCore`/`isPendingCore` (RESERVED+rid → ทั้งคู่ true; IN_USE+rid+ไม่มี line → held true pending false; IN_USE+line → ทั้งคู่ false; RESERVED ไม่มี rid → ทั้งคู่ false; PEA_INTERNAL → false)
- [ ] **Step 2: รันให้เห็นว่าล้ม** `npx vitest run src/lib/reservations/compute.test.ts` — Expected: FAIL
- [ ] **Step 3: สคีมา + migration** — `Reservation` เพิ่ม `confirmedAt DateTime?`, `confirmedBy String?`, `decisionNote String?`; enum เพิ่ม `CONFIRMED`; migration: `ALTER TYPE "ReservationStatus" ADD VALUE 'CONFIRMED';` + `ALTER TABLE "Reservation" ADD COLUMN ...` ×3 (nullable, ไม่ backfill — ใบที่มีอยู่เป็นรอยืนยัน); รัน `migrate deploy`, `generate`, และ `migrate diff` ต้องไม่มีส่วนต่าง
- [ ] **Step 4: implement** ฟังก์ชันตามลายเซ็นข้างบนใน `compute.ts` (แทน `reservationStatus` เดิม; ลำดับตรวจเมื่อ `held===0`: `bound>0 || current==="LINKED"` → LINKED; `internal && confirmed` → CONFIRMED; อื่น ๆ → CANCELLED) และ label ใน `labels.ts`. `syncReservationsTx` ยังเรียกลายเซ็นเดิมอยู่ — ปรับชั่วคราวให้ tsc ผ่านโดยส่ง `{ held: open, bound: bound.length, confirmed: false, internal: false, current }` (Task 2 ทำให้ถูกต้อง)
- [ ] **Step 5: รันเทสต์ + `tsc` + `eslint` + ชุด `src/lib/reservations`** — Expected: PASS (int test เดิมต้องยังผ่าน)
- [ ] **Step 6: Commit** `feat(reservations): สคีมาและฟังก์ชันคำนวณสำหรับการยืนยันโดย กบข.`

---

### Task 2: ยืนยัน/ไม่รับ + ปรับ sync และตัวกั้นใน lib

**Files:**
- Modify: `src/lib/reservations/save.ts`, `src/lib/reservations/validate.ts`
- Test: `src/lib/reservations/save.int.test.ts`, `src/lib/reservations/validate.test.ts`

**Interfaces:**
- Consumes: Task 1 (`reservationStatus`, `isHeldCore`)
- Produces:
  - `confirmReservationTx(tx: TX, id: string, actor: string): Promise<Saved>`
  - `rejectReservationTx(tx: TX, id: string, note: string, actor: string): Promise<Saved>`
  - `parseDecisionNote(fd: FormData): { ok: true; note: string } | { ok: false; errors: FieldErrors }` (ใน `validate.ts`; ฟิลด์ชื่อ `note`; trim; ว่าง → error `note: "ระบุเหตุผลที่ไม่รับ"`; > 500 → error)
  - ปรับพฤติกรรม: `syncReservationsTx` นับ `held` ด้วย `isHeldCore` (core) และ port ที่ `!contractId` (ใบที่ `confirmedAt` ว่างหรือไม่ก็ตาม), ส่ง `confirmed = confirmedAt != null`, `internal = orgKind === "INTERNAL"`; `updateReservationTx` (อนุญาต `OPEN`/`CONFIRMED`), `cancelReservationTx`, `releaseItemTx` ทำงานกับรายการที่ถืออยู่ (core `RESERVED`/`IN_USE` ที่ `isHeldCore`, port ไม่มีสัญญา); `moveReservedCoreTx` และ `releaseItemTx` ของใบที่ยืนยันแล้ว: ย้ายเลข **ไม่ได้** (ข้อความ "ย้ายเลขได้เฉพาะการจองที่รอยืนยัน"); `bindPortTx` ปฏิเสธใบที่ยังไม่ยืนยัน (ข้อความ "การจองนี้ยังไม่ได้รับการยืนยันจาก กบข.")

- [ ] **Step 1: เขียนเทสต์ int ที่ล้ม** (ใช้ `setup`/`reserve` เดิม; ใบ `reserve` = รอยืนยัน): (a) ยืนยันใบภายนอก → core ทุกแกน `IN_USE` ไม่มี `serviceLineItemId`, คง `reservationId`/`usedBy`/`statusReason`, ใบ `CONFIRMED` + `confirmedAt/By`; (b) ยืนยันใบภายใน → core `PEA_INTERNAL`, `reservationId` เป็น null, `usedBy`/`statusReason` คงไว้, ใบ `CONFIRMED`, และ `setCoreStatusTx` ตั้งสถานะต่อได้ (Review Focus 5); (c) ยืนยันซ้ำ → `{ message }` ครั้งที่สอง, ใบ/core ไม่เปลี่ยน; ยืนยันใบ `CANCELLED`/`LINKED` → `{ message }` (Review Focus 1); (d) race: core หนึ่งแกนถูกเปลี่ยนสถานะระหว่างทาง (ใช้รูปแบบ stale-read + savepoint ของเทสต์ race เดิม) → `rejects.toBeInstanceOf(ReservationConflict)` และใบยัง `OPEN` (Review Focus 3); (e) ไม่รับ: ใส่เหตุผล → core คืนว่างด้วย `FREED_CORE`, port ถูกลบ, ใบ `CANCELLED`, `decisionNote` ถูกเก็บ; เหตุผลว่าง/ช่องว่างล้วน → `{ message/errors }` ไม่คืน core (Review Focus 2); ไม่รับใบที่ยืนยันแล้ว → ปฏิเสธ; (f) ยกเลิกใบภายนอกที่ยืนยันแล้วซึ่ง core 1 ใน 3 ผูกสัญญาไปแล้ว → คืนเฉพาะ 2 แกนที่ไม่ผูก, core ที่ผูกคง `IN_USE`+สัญญา, ใบ `LINKED` (Review Focus 4); (g) แก้ไข/ปล่อยรายการของใบ `CONFIRMED` ภายนอกได้ (คืนเป็นว่าง), `moveReservedCoreTx` ของใบที่ยืนยันแล้วถูกปฏิเสธ; (h) port: ยืนยันภายนอก → แถวคงอยู่ ใบ `CONFIRMED`; ยืนยันภายใน → `reservationId` ล้าง owner `PEA`; `bindPortTx` ใบที่ยังไม่ยืนยันถูกปฏิเสธ; ไม่รับ → ลบแถว. เทสต์ `parseDecisionNote` ใน `validate.test.ts`
- [ ] **Step 2: รันให้ล้ม** `npx vitest run src/lib/reservations` — Expected: FAIL
- [ ] **Step 3: implement** `confirmReservationTx`/`rejectReservationTx` — ยืนยันได้เมื่อ `status==="OPEN" && confirmedAt==null` เท่านั้น; ภายนอก: `coreAssignment.updateMany({ where: { reservationId: id, status: "RESERVED" }, data: { status: "IN_USE" } })` แล้วตรวจ count เท่ากับจำนวน core ที่อ่านไว้ ไม่เท่า → `throw new ReservationConflict`; ภายใน: `updateMany` เป็น `PEA_INTERNAL` + `reservationId: null` (ตรวจ count เช่นกัน) และ port `reservationId: null`; ตั้ง `confirmedAt/confirmedBy` แล้ว `syncReservationsTx`. `rejectReservationTx`: เฉพาะใบที่ยังไม่ยืนยัน; คืน core ด้วย `FREED_CORE`, ลบ port; เก็บ `decisionNote`; sync. ปรับ `syncReservationsTx` และตัวกั้นตามบล็อก Interfaces; คง `reservationIdsOf…` เดิม
- [ ] **Step 4: รันให้ผ่าน + แก้เทสต์เดิมที่ได้รับผล** (เทสต์ที่ยืนยันสถานะหลังปล่อย/ผูกสัญญาต้องยังผ่าน) — `npx vitest run src/lib/reservations src/lib/fiber src/lib/bandwidth src/lib/contracts`; `tsc`, `eslint`
- [ ] **Step 5: Commit** `feat(reservations): ยืนยัน/ไม่รับการจอง และปรับการคำนวณสถานะ (lib)`

---

### Task 3: ชุด core ที่สัญญา claim ได้ + คำแนะนำผูกสัญญา

**Files:**
- Modify: `src/lib/fiber/compute.ts` (`CoreRow`, `planLineCores`), `src/lib/fiber/save.ts` (`coreRows` select), `src/lib/contracts/save.ts` (`applyCores`), `src/lib/reservations/load.ts` (`lineSuggestions`)
- Test: `src/lib/fiber/compute.test.ts`, `src/lib/fiber/save.int.test.ts`, `src/lib/reservations/bind.int.test.ts`, `src/lib/reservations/load.int.test.ts`

**Interfaces:**
- Consumes: Task 1 (`isPendingCore`, `isHeldCore`), Task 2
- Produces: `CoreRow` เพิ่ม `reservationId: string | null`; `isClaimableCore(c: CoreRow-like): boolean` ใน `fiber/compute.ts` = `status==="FREE" && !serviceLineItemId` **หรือ** `status==="RESERVED" && !reservationId` (core "จอง" แบบเดิมก่อนมีระบบจอง) **หรือ** `status==="IN_USE" && !serviceLineItemId && reservationId` (ใบภายนอกที่ยืนยันแล้ว)

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — `planLineCores`: claim core `FREE`, `RESERVED` ไม่มี rid, `IN_USE`ไม่มี line+มี rid ผ่าน; core `RESERVED` ที่มี rid (รอยืนยัน) → `{ ok:false, error: "core N ไม่ว่าง" }`; int: `assignLineCoresTx` กับ core ใบที่ยืนยันแล้วแล้วใบเป็น `LINKED` + `contractId`; กับ core รอยืนยันได้ `errors.cores` และ core ไม่เปลี่ยน; สร้างสัญญาที่ระบุเลข core ที่ยืนยันแล้ว → ผูกได้ ใบ `LINKED`; ระบุเลข core ที่รอยืนยัน → ตกเป็นแถว "รอระบุ" ตามพฤติกรรมเดิมของ core ที่ไม่ว่าง (ไม่ผูก, ไม่ error); `lineSuggestions` คืนคำแนะนำเฉพาะใบที่ยืนยันแล้วและนับ core ที่ `isHeldCore` (ใบรอยืนยัน → ไม่มีคำแนะนำ)
- [ ] **Step 2: รันให้ล้ม** `npx vitest run src/lib/fiber src/lib/reservations src/lib/contracts`
- [ ] **Step 3: implement** — `coreRows` select `reservationId`; `planLineCores` ใช้ `isClaimableCore` แทน `["FREE","RESERVED"].includes(...)`; `applyCores` เปลี่ยน `status: { in: [...] }` เป็น `where` ที่เทียบเท่า `isClaimableCore` (OR สามเงื่อนไข) — core อื่นยังตกเป็น "รอระบุ"; `lineSuggestions`: `held()` เป็นใบ `confirmedAt != null` และ core ตาม `isHeldCore` (select เพิ่ม `reservationId`/`serviceLineItemId`/`confirmedAt`)
- [ ] **Step 4: รันให้ผ่าน** ชุดเดิม + `tsc` + `eslint`
- [ ] **Step 5: Commit** `feat(reservations): สัญญาผูก core ที่ยืนยันแล้วได้ และกันผูก core ที่รอยืนยัน`

---

### Task 4: การแจ้งเตือน

**Files:**
- Modify: `src/lib/notifications/rules.ts`
- Test: `src/lib/notifications/rules.test.ts`

**Interfaces:**
- Consumes: payload `href` แบบเดิม (`/fiber?reservations=1` | `/bandwidth?reservations=1`)
- Produces: `NotificationType` เพิ่ม `"RESERVATION_CONFIRMED" | "RESERVATION_REJECTED"`

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — สร้างใบโดย `KBT` → `toTech` ข้อความ "… รอเชื่อมต่อใช้งาน"; โดย `TECH` → แจ้ง `KBT` "กบข./กดส. จองให้ … — รอเชื่อมต่อใช้งาน" (ไม่แจ้ง TECH เอง); update ใบ `confirmedAt` null→มีค่า → แจ้ง `KBT` `RESERVATION_CONFIRMED` (ภายนอก: "รอ กบท. ผูกสัญญา"; ภายใน: แจ้งว่า core เป็น กฟภ.ใช้เอง); update ใบเป็น `CANCELLED` พร้อม `decisionNote` ใหม่ → แจ้ง `KBT` `RESERVATION_REJECTED` พร้อมเหตุผล; update ใบอื่น (แก้รายละเอียด/ผูกสัญญา) → ไม่แจ้ง; `CoreAssignment`: งด `CORE_CHANGED` เมื่อ before เป็น `RESERVED`+rid (ยืนยัน — มีแล้ว), และเมื่อ before เป็น `IN_USE` ที่มี rid และไม่มี `serviceLineItemId` (ผูกสัญญา/ยกเลิกใบที่ยืนยันแล้ว); core ที่ผูกสัญญาแล้วถูกสัญญาคืน (before มี `serviceLineItemId`) ยังแจ้งตามเดิม
- [ ] **Step 2: รันให้ล้ม** `npx vitest run src/lib/notifications`
- [ ] **Step 3: implement** ใน `case "Reservation"` (create: ข้อความใหม่ตามบทบาท; update: ตรวจ `before.confirmedAt`/`after.confirmedAt` และ `after.status === "CANCELLED" && after.decisionNote && !before.decisionNote`) และขยายเงื่อนไขงดใน `case "CoreAssignment"`
- [ ] **Step 4: รันให้ผ่าน** + `tsc` + `eslint`
- [ ] **Step 5: Commit** `feat(reservations): แจ้งเตือนรอยืนยัน/ยืนยัน/ไม่รับ และงดแจ้งราย core ซ้ำ`

---

### Task 5: ข้อมูลที่ส่งถึงหน้าจอ + ตัวนับ port

**Files:**
- Modify: `src/lib/reservations/load.ts`, `src/lib/fiber/load.ts` (`CoreReservation`, `coreReservationSelect`), `src/lib/contracts/load-cores.ts`, `src/lib/bandwidth/{load.ts,count.ts,load-points.ts}`
- Test: `src/lib/bandwidth/count.test.ts` (หรือไฟล์เทสต์ `countPorts` ที่มีอยู่), `src/lib/reservations/load.int.test.ts`

**Interfaces:**
- Consumes: Task 1, 2
- Produces:
  - `ReservationRow` เพิ่ม `confirmedAt: Date | null; confirmedBy: string | null; decisionNote: string | null`; `ReservationItem.open` เปลี่ยนความหมายเป็น "ใบยังถืออยู่และยกเลิกจองได้" (core `isHeldCore`, port ไม่มีสัญญา)
  - `CoreReservation` (fiber/load) เพิ่ม `confirmed: boolean`
  - `PortRow.reservation` เพิ่ม `confirmed: boolean`
  - `countPorts` — `reserved` นับเฉพาะ port ที่ถือโดยใบ **ที่ยังไม่ยืนยัน**; port ของใบที่ยืนยันแล้ว (ไม่มีสัญญา) นับตามเจ้าของ (CUSTOMER/OTHER); เปลี่ยนพารามิเตอร์ port เป็น `{ ownerType; contractId: string | null; reservation: { confirmed: boolean } | null }`
  - `loadOpenReservedPorts` — คืนเฉพาะ port ของใบที่ **ยืนยันแล้ว** และยังไม่ผูกสัญญา (ใช้เป็นตัวเลือก "ใช้ port ที่จองไว้")
  - ตัวนับ "จอง" รวมที่ `bandwidth/load.ts` (บรรทัดที่นับ `reservationId not null, contractId null`) นับเฉพาะใบที่ยังไม่ยืนยัน

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — `countPorts`: port ใบรอยืนยัน → `reserved`, ใบยืนยันแล้ว/ไม่มีสัญญา → นับตามเจ้าของ, port มีสัญญา → ตามเจ้าของ; int: `listReservations` แถวมี `confirmedAt/confirmedBy/decisionNote`, `items[].open` เป็น true ทั้ง core รอยืนยันและ core `IN_USE` ที่ถืออยู่ และเป็น false ของ core ที่ผูกสัญญา; core ภายในที่ยืนยันแล้วไม่โผล่ใน `items` (Review Focus 5); `loadOpenReservedPorts` ไม่คืน port ใบรอยืนยัน
- [ ] **Step 2: รันให้ล้ม**
- [ ] **Step 3: implement** ตามบล็อก Interfaces (เพิ่ม `confirmedAt` ใน select ของ core/port reservation แล้วแปลงเป็น `confirmed`; อัปเดตผู้เรียก `countPorts` ทั้งหมด)
- [ ] **Step 4: ไล่ตรวจที่นับ/กรอง `IN_USE`** — `grep -rn "IN_USE" src --include=*.ts --include=*.tsx` แล้วดูว่าที่ไหนสมมติว่า core `IN_USE` ต้องมี `serviceLineItemId` (ตัวกรอง "ใช้งาน" ในรายการเส้นทาง `fiber/compute.ts`, สรุปต่อสัญญา, ตัวกั้นการลบเส้นทางใน `fiber/save.ts`, แดชบอร์ด) — แก้เฉพาะที่พังจริงและจดที่เปลี่ยนความหมายไว้สำหรับ Task 11
- [ ] **Step 5: รันให้ผ่าน** `npx vitest run src/lib` + `tsc` + `eslint` (tsc ชี้ผู้เรียกที่ตกหล่น)
- [ ] **Step 6: Commit** `feat(reservations): ส่งข้อมูลการยืนยันถึงหน้าจอและปรับตัวนับ port`

---

### Task 6: Server actions

**Files:**
- Modify: `src/app/(app)/reservations/actions.ts`

**Interfaces:**
- Consumes: Task 2 (`confirmReservationTx`, `rejectReservationTx`, `parseDecisionNote`), Task 1 (`canConfirm`)
- Produces:
  - `confirmReservation(id: string): Promise<FormState>`
  - `rejectReservation(id: string, _prev: FormState, fd: FormData): Promise<FormState>` — ฟิลด์ `note`; ผิดข้อกำหนด → `{ errors: { note } }`
  - ทั้งสองคืนข้อความ "การยืนยัน/ไม่รับการจองทำได้เฉพาะ กบข./กดส." เมื่อ role ไม่ใช่ `TECH`
  - `moveReservedCore`/`updateReservation`/`releaseReservationItem`/`cancelReservation` ไม่ต้องเปลี่ยนลายเซ็น (กั้นที่ lib แล้ว)

- [ ] **Step 1:** เขียน `confirmer()` (เหมือน `reserver()` แต่ใช้ `canConfirm`) และ action ทั้งสองผ่าน `run(actor, what, reason, fn)` — เหตุผลของ audit: "ยืนยันการจอง" / "ไม่รับการจอง"
- [ ] **Step 2:** `tsc` + `eslint` + `npx vitest run src/lib/reservations` ผ่าน (actions ผูก `getCurrentUser` จึงตรวจพฤติกรรมจริงใน Task 10)
- [ ] **Step 3: Commit** `feat(reservations): action ยืนยัน/ไม่รับการจอง (เฉพาะ กบข./กดส.)`

---

### Task 7: หน้าต่างการจอง (แท็บ ปุ่ม ป้าย)

**Files:**
- Modify: `src/components/reservations/{reservations-panel,reservation-card,reservations-button}.tsx`

**Interfaces:**
- Consumes: Task 5 (`ReservationRow` ใหม่), Task 6 (actions)
- Produces: `ReservationsPanel` รับพร็อพ `mayConfirm: boolean` เพิ่ม (ส่งจาก `ReservationsButton` ด้วย `canConfirm(user.role)`); `ReservationCard` รับ `mayConfirm: boolean` (`OpenReservationsSection` ส่งต่อพร็อพเดียวกัน; อัปเดตผู้เรียก `OpenReservationsSection` ในหน้า `/fiber/[id]` และ `/bandwidth/devices/[id]`)

- [ ] **Step 1: แท็บ** — `ALL` (ค่าเริ่มต้น: ใบรอยืนยัน + ใบ `CONFIRMED` ภายนอกที่ยังไม่ผูก), `WAIT_CONFIRM` ("รอเชื่อมต่อใช้งาน": `status OPEN`), `WAIT_CONTRACT` ("รอผูกสัญญา": `CONFIRMED` + ภายนอก); เอาแท็บ "ภายใน กฟภ." ออก; ใบ `LINKED`/`CANCELLED`/`CONFIRMED` ภายในไม่แสดง; ตัวเลขบนปุ่ม "การจอง (n)" = `mayConfirm ? จำนวนรอยืนยัน : จำนวนรอผูกสัญญา` (aria-label บอกความหมาย)
- [ ] **Step 2: การ์ด/รายละเอียด** — ป้ายสถานะ: `OPEN` "รอเชื่อมต่อใช้งาน", `CONFIRMED` ภายนอก "ยืนยันแล้ว · รอผูกสัญญา" (แสดงผู้ยืนยัน/เวลา); `TECH` เห็นปุ่ม **ยืนยันการจอง** (primary, ใช้ `ConfirmDelete` ที่มี `confirmLabel`) และ **ไม่รับ** (กล่องมี textarea `note` บังคับ ผิด → แสดง `errors.note`) เฉพาะใบ `OPEN`; คำแนะนำ "ผูกด้วย core …" แสดงเฉพาะ `CONFIRMED`; "แก้ไข"/"ยกเลิกการจอง"/แนบไฟล์ใช้ได้ทั้ง `OPEN` และ `CONFIRMED`; `STATUS_TONE`/`statusText` รองรับ `CONFIRMED`
- [ ] **Step 3:** `tsc` + `eslint` ผ่าน
- [ ] **Step 4: Commit** `feat(reservations): หน้าต่างการจองแสดงรอยืนยัน และปุ่มยืนยัน/ไม่รับ`

---

### Task 8: แผง core และตัวเลือกผูกสัญญา

**Files:**
- Modify: `src/components/fiber/core-grid.tsx`, `src/components/fiber/line-cores.tsx`, `src/components/fiber/core-tone.tsx` (ถ้าต้องป้าย), `src/app/(app)/fiber/[id]/page.tsx` (ส่งพร็อพที่จำเป็น)

**Interfaces:**
- Consumes: Task 5 (`CoreCell.reservation.confirmed`), Task 1 (`isHeldCore`/`isPendingCore` — import ใน client component ได้เพราะเป็น pure)

- [ ] **Step 1: `CorePanel`** — `held` เปลี่ยนจาก `cell.status === "RESERVED"` เป็น `isHeldCore(...)` (ใช้ `cell.reservation` + `holder`): core ที่ถืออยู่ทั้งรอยืนยันและยืนยันแล้วแสดงข้อมูลใบจอง (หน่วยงาน ผู้ขอ เหตุผล) แก้สถานะที่นี่ไม่ได้; core รอยืนยันมีป้าย "รอเชื่อมต่อใช้งาน"; ย้ายเลข (`MoveReserved`) แสดงเฉพาะ core ที่ `isPendingCore`; ปุ่มถังขยะ "ยกเลิกจอง core N" คงไว้ทั้งสองกรณี
- [ ] **Step 2: ตาราง core/โหมดเลือก/ตัวเลือก "จอง"** — `isFree` ไม่เปลี่ยน (core ที่ถืออยู่ไม่ว่าง); ตรวจว่าสี `IN_USE` ของ core ที่ยืนยันแล้ว (ไม่มี holder) แสดงถูกและ `aria-label`/`title` ใช้ชื่อหน่วยงานแทนสัญญา
- [ ] **Step 3: `AssignForm`** — `selectable = own || isClaimableCore-เทียบเท่า` (FREE ไม่มี holder, RESERVED ไม่มี `reservation`, ใบยืนยันแล้วที่ถืออยู่); core รอยืนยัน (`isPendingCore`) **เลือกไม่ได้** ป้าย "รอเชื่อมต่อใช้งาน — เลือกไม่ได้"; คำเตือนหน่วยงานไม่ตรงคงไว้สำหรับ core ที่ถืออยู่ของใบยืนยันแล้ว; แก้ข้อความ `LineCoresPanel` ให้ตรงชุดที่เลือกได้ใหม่
- [ ] **Step 4:** `tsc` + `eslint` ผ่าน
- [ ] **Step 5: Commit** `feat(reservations): แผง core แสดงรอยืนยัน/ยืนยันแล้ว และกันผูก core ที่รอยืนยัน`

---

### Task 9: แผง port และการผูก port

**Files:**
- Modify: `src/components/bandwidth/port-grid.tsx`, `src/components/bandwidth/route-ports.tsx`

**Interfaces:**
- Consumes: Task 5 (`PortRow.reservation.confirmed`, `loadOpenReservedPorts` ที่คืนเฉพาะใบยืนยันแล้ว)

- [ ] **Step 1: `port-grid`** — `heldOf` แยกเป็น `pendingOf(p)` (ใบรอยืนยัน → สี/ป้าย "จอง · รอเชื่อมต่อใช้งาน") และ `heldOf(p)` (ใบที่ถืออยู่ทั้งสองแบบ ไม่มีสัญญา → ใช้แสดงข้อมูลใบ/ถังขยะ "ยกเลิกจอง"); port ของใบที่ยืนยันแล้วแสดงสีตามเจ้าของ; ย้ายเลข (`MovePort`) เฉพาะ `pendingOf`; legend "จอง" ใช้ตัวนับใหม่
- [ ] **Step 2: `route-ports` (`ReservedPicker`)** — ตัวเลือกมาจาก `loadOpenReservedPorts` ที่กรองใบยืนยันแล้วอยู่แล้ว; ตรวจข้อความช่วยเหลือให้บอกว่า "แสดงเฉพาะ port ที่ กบข. ยืนยันแล้ว"
- [ ] **Step 3:** `tsc` + `eslint` ผ่าน
- [ ] **Step 4: Commit** `feat(reservations): แผง port แสดงรอยืนยัน/ยืนยันแล้ว และผูกได้เฉพาะ port ที่ยืนยัน`

---

### Task 10: ตัวสลับ role เฉพาะ dev + ตรวจในเบราว์เซอร์ (ต้องผู้ใช้เห็นชอบ)

> ตอนนี้ `getCurrentUser()` คืน `KBT` ตายตัว (`src/lib/auth.ts`) จึงกดยืนยันในเบราว์เซอร์ไม่ได้เลย task นี้เพิ่มทางลัดสำหรับทดสอบเท่านั้น ถ้าผู้ใช้ไม่เห็นชอบ ให้ข้าม task นี้และบอกชัดว่าตรวจฝั่ง `TECH` ด้วย int test อย่างเดียว

**Files:**
- Modify: `src/lib/auth.ts`
- Test: `src/lib/auth.test.ts` (สร้างใหม่)

**Interfaces:**
- Produces: `devRoleOverride(env: { NODE_ENV?: string; DEV_AS_ROLE?: string }): UserRole | null` — คืน `"TECH"` หรือ `"EXEC"` เฉพาะเมื่อ `NODE_ENV !== "production"` และ `DEV_AS_ROLE` เป็นค่านั้นพอดี; อื่น ๆ → `null`; `getCurrentUser()` ใช้ค่านี้ (TECH: `id "demo-tech"`, `unit "TECH"`, ชื่อหน่วย "กองบริหารระบบสื่อสาร (ตัวอย่าง)"; EXEC: `id "demo-exec"`, `unit` ที่ใช้อยู่กับ role นี้ใน `OrgUnit`)

- [ ] **Step 1: เขียนเทสต์ที่ล้ม** — `devRoleOverride({ NODE_ENV: "production", DEV_AS_ROLE: "TECH" })` → `null` (ห้ามทำงานบน production); `{ NODE_ENV: "development", DEV_AS_ROLE: "TECH" }` → `"TECH"`; ค่าอื่น (`"KBT"`, `"ADMIN"`, ว่าง) → `null`
- [ ] **Step 2: implement** + ปรับ `getCurrentUser`; ระบุคอมเมนต์ `shortcut: dev-only role switch, remove when real auth lands`
- [ ] **Step 3: ตรวจเบราว์เซอร์** — รัน dev server จาก worktree ด้วย `DEV_AS_ROLE=TECH`: (ก) KBT จองหลาย core → core ขึ้น "จอง"+รอเชื่อมต่อใช้งาน, ผูกสัญญาไม่ได้; (ข) TECH ยืนยันใบภายใน → core "กฟภ.ใช้เอง", ใบหาย; ยืนยันใบภายนอก → core "ใช้งาน" ไม่มีสัญญา, ใบอยู่แท็บรอผูกสัญญา, ผูกด้วยคำแนะนำได้ → ใบ `LINKED`; (ค) ไม่รับพร้อมเหตุผล → core ว่าง; (ง) TECH จองเองแล้วรอยืนยัน; (จ) port เทียบเท่า; (ฉ) แจ้งเตือนที่กระดิ่งของแต่ละฝ่าย; เก็บกวาดข้อมูลทดสอบที่สร้างเอง (อย่าแตะใบ "กบข." เดิมของผู้ใช้); คืน `DEV_AS_ROLE` ให้ไม่ตั้งค่า
- [ ] **Step 4: Commit** `feat(auth): ตัวสลับ role เฉพาะ dev สำหรับทดสอบ กบข./ผู้บริหาร`

---

### Task 11: เอกสาร + ตรวจทั้งชุด

**Files:**
- Modify: `docs/REQUIREMENTS.md` (§2 สิทธิ์ยืนยัน, §3 กฎใบจอง/ขั้นยืนยัน/สถานะ core หลังยืนยัน, §7 สี/ป้ายรอยืนยัน, §9 ถ้ามีการนับ "ใช้งาน"), `docs/PLAN.md` (หัวข้อ E เพิ่มข้อ 15), `AGENTS.md` (Agent notes: การตัดสินใจหลัก, สิ่งที่ไม่ได้ตรวจ, **ตัวเลข "ใช้งาน" รวม core ภายนอกที่ยืนยันแล้วแต่ยังไม่มีสัญญา**)

- [ ] **Step 1:** อัปเดตเอกสารให้ตรงกับที่ทำจริง (รวมกฎ: ใบของ `TECH` รอยืนยันเหมือนกัน; ย้ายเลขเฉพาะรอยืนยัน; core รอยืนยันห้ามผูก; ใบภายในยืนยันแล้วล้าง `reservationId`)
- [ ] **Step 2: ตรวจทั้งชุด** `npx tsc --noEmit`, `npx eslint .`, `npx vitest run` (ทั้งหมดผ่าน), `npm run build` (ผ่าน), `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code` (ไม่มีส่วนต่าง)
- [ ] **Step 3: Commit** `docs(reservations): บันทึกการยืนยันการจองโดย กบข. ใน REQUIREMENTS/PLAN/AGENTS`
