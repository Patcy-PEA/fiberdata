# หน้าท่อร้อยสาย `/ducts` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ทะเบียนจุด/เส้นทางท่อร้อยสาย (`/ducts`) + ผูกรายการ CONDUIT ในสัญญาเข้าทะเบียน และสร้างแถว "รอระบุ" ตามจำนวนท่อย่อยที่สัญญาขอ

**Architecture:** ใช้ `ConduitRoute → MainDuct → SubDuct → DuctBooking` เดิม ปรับ schema ให้ปลายทางเป็น optional และ `DuctBooking.subductId` เป็น null ได้ (null = รอระบุ) ฝั่งสัญญาเลียนแบบ Fiber: `ServiceLineItem.conduitRouteId` + จับคู่/สร้างจุดตอนบันทึก + `planDucts` (pure) เทียบกับ `planCores` หน้าจอเลียนแบบ `/fiber`

**Tech Stack:** Next.js 16 App Router, Prisma 7 + PostgreSQL, Tailwind 4, vitest (unit `*.test.ts`, integration `*.int.test.ts`)

**Spec:** `docs/superpowers/specs/2026-11-23-ducts-page-design.md`

## Global Constraints

- ทุกการเขียนผ่าน `auditedTransaction` และเขียนทีละแถว (ไม่ใช้ `createMany`/nested create) เพื่อให้ audit ครบ — ดูแบบอย่าง `src/lib/fiber/save.ts`
- เงินเป็น Decimal; **ห้ามแก้** `src/lib/billing` (CONDUIT = 9,385 บาท/km/ท่อย่อย/เดือน มี test แล้ว) และ **ห้ามแตะงาน Bandwidth** (branch `feat/bandwidth-circuits-form`)
- สิทธิ์: `KBT` + `TECH` แก้ไขได้, `EXEC` ดูอย่างเดียว (action ตรวจ `getCurrentUser().role`; UI ซ่อนปุ่ม + banner read-only แบบ `src/components/fiber/read-only.tsx`)
- UI ภาษาไทย ฟอนต์/สีตาม token ใน `docs/DESIGN.md`; ไฟล์ใช้ CRLF; ไม่มี Python ใช้ node
- ท่อใหญ่ 1–2 ท่อต่อจุด, ท่อย่อย 3 ท่อต่อท่อใหญ่; "รอระบุ" ห้ามนับรวมเป็น "ว่าง"
- migration ตั้งชื่อ `20261123120000_ducts_registry` (ตามหลัง `20261123090000_bandwidth_devices`)
- ทำใน worktree นี้เท่านั้น; commit ภาษาไทยบน branch `claude/ducts-page-2a1744` — **commit/push เมื่อผู้ใช้สั่งเท่านั้น**

## Review Focus

1. จุดเดียว: ปลายทางว่าง/ช่องว่างล้วน = จุดเดียว; ชื่อต้นทางเดียวกันที่ต่างกันแค่ช่องว่าง/ตัวพิมพ์ ถือเป็นจุดซ้ำ (error ตอนเพิ่ม/แก้ไข) — Task 2, 3
2. ต้นทาง→ปลายทางกลับทิศ (A→B กับ B→A) ซ้ำกัน; จุดเดียว "A" ไม่ซ้ำกับ "A→B" — Task 2, 3
3. ลดท่อใหญ่ 2→1 เมื่อท่อใหญ่ที่จะลบมีการระบุ/จองอยู่ ต้อง error ไม่ใช่ลบทิ้งเงียบ ๆ — Task 3
4. ยกเลิก/ลบสัญญา/ลบฉบับล่าสุด: แถวรอระบุหาย, ท่อย่อยที่ไม่เหลือการจอง → FREE; กลับมาใช้งานแล้วรอระบุกลับมา; รอระบุไม่ถูกนับเป็นว่างในตาราง — Task 4, 5
5. จำนวนท่อย่อยในสัญญาเป็น 0/ทศนิยม/เกินจำนวนท่อย่อยของจุด (ท่อใหญ่ × 3) ต้อง error ราย-แถวก่อนเขียนอะไร — Task 4

---

### Task 1: Schema + migration

**Files:**
- Modify: `prisma/schema.prisma` (ส่วน `ConduitRoute`, `DuctBooking`, `ServiceLineItem`, `Contract`/`Customer`/`Region` relation ที่เกี่ยว)
- Create: `prisma/migrations/20261123120000_ducts_registry/migration.sql`
- Modify: `src/lib/contracts/delete.ts` (ชนิดของ `subductId` ที่เป็น null ได้)

**Interfaces:**
- Produces (Prisma): `ConduitRoute { origin, destination: String?, province: String?, district: String?, note: String?, deletedAt: DateTime? , bookings, lineItems }`; `ServiceLineItem.conduitRouteId: String?`; `DuctBooking { routeId: String (required), subductId: String?, serviceLineItemId: String? (onDelete: SetNull), note?: no }`

- [ ] **Step 1:** แก้ schema ตามข้างบน เพิ่ม `@@index([routeId])` / `@@index([conduitRouteId])` / `@@index([serviceLineItemId])`; `DuctBooking.serviceLineItem` ใช้ `onDelete: SetNull` (การแก้ฉบับเดิม/ลบฉบับล่าสุดลบรายการบริการ ต้องไม่ติด FK)
- [ ] **Step 2:** `npx prisma migrate dev --create-only --name ducts_registry` แล้วแก้ SQL ให้ `DuctBooking.routeId` เพิ่มเป็น nullable → `UPDATE` เติมจาก `SubDuct → MainDuct.routeId` → ตั้ง `NOT NULL`; ตรวจชื่อโฟลเดอร์ตรง `20261123120000_ducts_registry`
- [ ] **Step 3:** `npx prisma migrate deploy && npx prisma generate`; ถ้า PostgreSQL ค้าง (error 487) ทำตาม AGENTS.md
- [ ] **Step 4:** `npx tsc --noEmit` แก้ที่พัง — `delete.ts` กรอง `subductId` ที่เป็น null ออกก่อนคืน SubDuct เป็น FREE (`bookings.map(b => b.subductId).filter((x): x is string => !!x)`)
- [ ] **Step 5:** `npx vitest run src/lib/contracts` ผ่านเท่าเดิม (ยกเว้น `audit.int.test.ts` "ยกเลิกสัญญา" ที่ fail อยู่ก่อนแล้วเพราะข้อมูล dev DB)
- [ ] **Step 6:** commit `feat(ducts): schema ทะเบียนท่อ — ปลายทางไม่บังคับ, รอระบุ (DuctBooking ไม่มีท่อย่อย)`

---

### Task 2: Pure logic — validate, key, plan (TDD)

**Files:**
- Create: `src/lib/ducts/validate.ts`, `src/lib/ducts/validate.test.ts`, `src/lib/ducts/compute.ts`, `src/lib/ducts/compute.test.ts`, `src/lib/ducts/labels.ts`

**Interfaces:**
- Produces:
  - `type RouteInput = { origin: string; destination: string | null; distanceKm: string; regionId: string | null; province: string | null; district: string | null; note: string | null; mainDucts: 1 | 2 }`
  - `parseRoute(src: { get(name: string): unknown }): Parsed<RouteInput>` — แบบเดียวกับ `parseSegment` (`src/lib/fiber/validate.ts`); ต้นทางบังคับ ≤200; ปลายทางว่าง→null; ปลายทางต้องไม่เท่ากับต้นทาง (ตาม `normNode`); km ทศนิยม ≤3 ตำแหน่ง ≥0; `mainDucts` ∈ {1,2}
  - `ductRouteKey(origin: string, destination: string | null): string` — จุดเดียว = `normNode(origin)`; มีปลายทาง = `routeKey(origin, destination)` (ไม่สนทิศทาง) — ใช้ `normNode`/`routeKey` จาก `@/lib/contracts/routes`
  - `type DuctNeed = { key: string; routeId: string; count: number }` (key = id รายการบริการ)
  - `type ExistingBooking = { id: string; routeId: string; subductId: string | null; serviceLineItemId: string | null }`
  - `type DuctPlan = { relink: { id: string; key: string }[]; createPending: { routeId: string; key: string; count: number }[]; removePending: string[]; releaseAssigned: string[] }`
  - `planDucts(existing: ExistingBooking[], needs: DuctNeed[]): DuctPlan` — ต่อจุด: เอา booking เดิมที่ระบุท่อย่อยแล้วมาผูกก่อน แล้วรอระบุ ตามลำดับ need; ขาด → `createPending`; เกิน → `removePending` (รอระบุก่อน) แล้ว `releaseAssigned`
  - `type RouteListItem = { id; origin; destination: string | null; distanceKm: string; regionCode: string | null; province: string | null; mainDucts: number; subducts: { free: number; reserved: number; inUse: number; pending: number } }`; `totalsOf(items: RouteListItem[])` รวมจำนวนจุด/km/ท่อย่อยแต่ละสถานะ (**ว่าง** = ท่อย่อยทั้งหมด − จอง − ใช้งาน − รอระบุ ไม่ติดลบ)
  - `labels.ts`: `SUBDUCT_STATUS_LABEL` (ว่าง/จอง/ใช้งาน), `MAIN_DUCT_OPTIONS`

- [ ] **Step 1:** เขียน test ก่อน — `validate.test.ts`: ปลายทางว่างเป็น null; ปลายทางเท่าต้นทางต่างแค่ช่องว่าง/ตัวพิมพ์ → error `destination`; `mainDucts="3"` error; km `"0.0001"` error; ชื่อยาว 201 ตัว error. `compute.test.ts`: `ductRouteKey("A ", null) === ductRouteKey(" a", null)`; `ductRouteKey("A","B") === ductRouteKey("b","a")`; `ductRouteKey("A",null) !== ductRouteKey("A","B")`; `planDucts` — (ก) ไม่มี existing need 2 → createPending 2; (ข) existing 3 (1 ระบุ + 2 รอระบุ) need 1 → relink ตัวที่ระบุแล้ว, removePending 2, releaseAssigned 0; (ค) existing 2 ระบุแล้ว need 1 → releaseAssigned 1; (ง) need 2 รายการบนจุดเดียวกัน (1+1) existing 2 → relink ทั้งคู่; (จ) need ต่างจุด ไม่ปนกัน; `totalsOf` — รอระบุไม่ถูกนับเป็นว่าง
- [ ] **Step 2:** `npx vitest run src/lib/ducts` → FAIL (ยังไม่มีไฟล์)
- [ ] **Step 3:** implement ตาม signature ข้างบน (pure ไม่แตะ db)
- [ ] **Step 4:** `npx vitest run src/lib/ducts` → PASS
- [ ] **Step 5:** commit `feat(ducts): logic ตรวจข้อมูลจุดท่อ, คีย์จุด, วางแผนรอระบุ + unit test`

---

### Task 3: Save + load (TDD, integration)

**Files:**
- Create: `src/lib/ducts/save.ts`, `src/lib/ducts/save.int.test.ts`, `src/lib/ducts/load.ts`

**Interfaces:**
- Consumes: Task 2 (`RouteInput`, `ductRouteKey`), `TX` จาก `@/lib/db`, `resolveRegionId` จาก `@/lib/fiber/compute`
- Produces:
  - `type Saved<T = object>` ใช้แบบเดียวกับ `src/lib/fiber/save.ts`
  - `createRouteTx(tx: TX, d: RouteInput): Promise<Saved<{ id: string }>>` — ตรวจจุดซ้ำด้วย `ductRouteKey` (เฉพาะ `deletedAt: null`) → error ที่ field `destination` (มีปลายทาง) หรือ `origin` (จุดเดียว); เขต: ใช้ `regionId` ที่เลือก ไม่เลือก → `resolveRegionId` จากจังหวัด/อำเภอ (ก๊อป `resolveLocation` จาก fiber/save.ts); สร้าง `MainDuct` ตาม `mainDucts` และ `SubDuct` 3 แถวต่อท่อใหญ่ ทีละแถว
  - `updateRouteTx(tx: TX, id: string, d: RouteInput): Promise<Saved>` — เพิ่มท่อใหญ่ 1→2 สร้างท่อใหญ่ที่ 2 + 3 ท่อย่อย; ลด 2→1: ถ้าท่อใหญ่ที่ 2 มี booking (ระบุแล้ว) ใน SubDuct ใดก็ได้ → `{ errors: { mainDucts: "…" } }` ไม่แก้อะไร; ไม่มี → ลบ SubDuct/MainDuct นั้น
  - `deleteRouteTx(tx: TX, id: string): Promise<Saved<{ hidden: boolean }>>` — มีสัญญาที่ใช้งานอยู่อ้างอยู่ (`ServiceLineItem.conduitRouteId` ของฉบับล่าสุดของสัญญาสถานะใช้งาน) → `{ message }` ไม่ลบ; ไม่มีอะไรอ้างถึงเลย (line item / booking / document) → ลบแถวจริง (SubDuct→MainDuct→Route); มีสัญญาเก่า/booking → ตั้ง `deletedAt` (soft) — ตามแบบ `deleteSegmentTx`
  - `load.ts`: `listRoutes(q: { q?: string; region?: string; contract?: string }): Promise<{ items: RouteListItem[]; total: number }>` (ค้นชื่อต้นทาง/ปลายทาง/จังหวัด; `contract` = เฉพาะจุดที่สัญญานั้นมี booking), `loadRoute(id: string): Promise<RouteDetail | null>` (ท่อใหญ่ → ท่อย่อย + booking พร้อมชื่อลูกค้า; กล่องรอระบุแยก: ชื่อบริษัท + เลขสัญญา + จำนวน; สัญญาที่ใช้จุดนี้), `loadRouteLites(): Promise<RouteLite[]>` โดย `RouteLite = { id; origin; destination: string | null; distanceKm: string; mainDucts: number; regionCode: string | null }` (ไว้ใช้ในฟอร์มสัญญา Task 5); ทุกตัวกรอง `deletedAt: null`

- [ ] **Step 1:** เขียน `save.int.test.ts` (ดูแบบ `src/lib/fiber/save.int.test.ts` — ใช้ `auditedTransaction` และเก็บกวาดข้อมูลทดสอบเอง): สร้างจุด 2 ท่อใหญ่ → มี MainDuct 2 และ SubDuct 6; จุดซ้ำ (ต่างแค่ช่องว่าง) → errors; A→B ซ้ำกับ B→A; "A" จุดเดียวไม่ซ้ำกับ A→B; ลด 2→1 เมื่อท่อใหญ่ 2 มี booking → error และ MainDuct ยังเป็น 2; ลด 2→1 ว่าง → เหลือ 1/3; audit log มีแถวของ route/mainDuct/subDuct ที่สร้าง; ลบจุดที่ไม่มีอะไรอ้างถึง → แถวหาย; ลบจุดที่ booking ผูกอยู่ → `hidden: true`
- [ ] **Step 2:** `npx vitest run src/lib/ducts/save.int.test.ts` → FAIL
- [ ] **Step 3:** implement `save.ts` และ `load.ts` ตาม signature
- [ ] **Step 4:** รัน test → PASS; `npx tsc --noEmit`
- [ ] **Step 5:** commit `feat(ducts): สร้าง/แก้ไข/ลบจุดท่อ + โหลดรายการและรายละเอียด`

---

### Task 4: เชื่อมสัญญา — จับคู่จุด, สร้างรอระบุ, คืนตอนยกเลิก/ลบ (TDD)

**Files:**
- Modify: `src/lib/contracts/validate.ts` (`LineDraft`/`ParsedLine` เพิ่ม `conduitRouteId: string | null` ตามรอย `fiberSegmentId`; CONDUIT quantity ต้องเป็นจำนวนเต็ม ≥1)
- Modify: `src/lib/contracts/save.ts` (บรรทัด ~71 `isRouteLine`, ~135 `resolveSegmentsTx`, ~191-208 `writeRevisionContent`, ~217 `applyCores` และจุดเรียกทั้ง 5 ที่: `createContractTx`, `reviseContractTx`, `editRevisionTx`, `deleteRevisionTx`, `replanLatestCoresTx`)
- Modify: `src/lib/contracts/cancel.ts` (`releaseCoresTx`), `src/lib/contracts/delete.ts` (ตรวจว่ายังถูกต้องกับ booking ที่ `subductId` เป็น null)
- Test: `src/lib/contracts/save.int.test.ts` (เพิ่ม case), `src/lib/contracts/cancel.int.test.ts` (เพิ่ม case), `src/lib/contracts/routes.test.ts` หรือไฟล์ใหม่ `src/lib/ducts/match.test.ts`

**Interfaces:**
- Consumes: Task 2 `planDucts`/`ductRouteKey`/`DuctNeed`; Task 3 `RouteLite`
- Produces:
  - `findDuctRoute(routes: RouteLite[], origin: string, destination: string | null): RouteLite | null` ใน `src/lib/ducts/compute.ts` (เทียบ `ductRouteKey`)
  - ใน save.ts: `resolveDuctRoutesTx(tx: TX, rev: ParsedRevision, ctx: { regionId: string | null; contractNo: string }): Promise<ParsedRevision>` — รายการ CONDUIT ที่ยังไม่มี `conduitRouteId`: จับคู่จุดเดิม; ไม่พบ → สร้างจุดใหม่ (1 ท่อใหญ่ + 3 ท่อย่อย, `distanceKm` = ค่าที่กรอกในแถว, `note: "สร้างจากสัญญา <เลข> — รอข้อมูลจริง"`, เขต = เขตสัญญา) แล้วเติม `conduitRouteId`; เรียกในที่เดียวกับ `resolveSegmentsTx` (หลังตรวจข้อมูลผ่านแล้วเท่านั้น)
  - `ductRouteErrors(tx, rev): Promise<FieldErrors>` ต่อเข้ากับ `segmentErrors` — `phases.i.lines.j.quantity` error เมื่อจำนวน > ท่อใหญ่×3 ของจุดที่เลือก/จับคู่ได้ (จุดใหม่ = 3) และ `conduitRouteId` ที่ไม่พบ/ถูกซ่อน → error
  - `applyDucts(tx: TX, contractId: string, customerId: string, needs: DuctNeed[]): Promise<void>` — โหลด `DuctBooking` ทั้งหมดของ `contractId`, เรียก `planDucts`, เขียนทีละแถว: `relink` อัปเดต `serviceLineItemId`; `createPending` สร้างแถว `{ routeId, contractId, customerId, serviceLineItemId: key, subductId: null, startDate: <วันที่สัญญามีผล หรือวันนี้> }`; `removePending` ลบ; `releaseAssigned` ลบ booking แล้วตั้ง `SubDuct.status = FREE` ถ้าไม่เหลือ booking อื่น
  - `writeRevisionContent` คืน `{ needs: CoreNeed[]; ducts: DuctNeed[] }` (หรือเพิ่มคืนค่าคู่กัน) — รายการ CONDUIT ในระยะที่มีผล (`pi === eff`) ที่มี `conduitRouteId` → `{ key: li.id, routeId, count: Math.round(Number(quantity)) }`
  - `releaseDuctsTx(tx: TX, contractId: string): Promise<void>` ใน `cancel.ts` เรียกจาก `releaseCoresTx`: ลบ booking ทั้งหมดของสัญญา + คืน SubDuct เป็น FREE ถ้าไม่เหลือ booking อื่น; `replanLatestCoresTx` เรียก `applyDucts` ด้วย (ดึง `customerId` ของสัญญา) เพื่อให้ "กลับมาใช้งาน" คืนรอระบุ

- [ ] **Step 1:** เขียน test ก่อน — `match.test.ts`: `findDuctRoute` จับคู่ไม่สนทิศทาง/ช่องว่าง; จุดเดียวไม่จับคู่กับจุดที่มีปลายทาง. `save.int.test.ts`: (ก) สร้างสัญญามีรายการ CONDUIT 2 ท่อย่อยที่จุดเดิม → มี DuctBooking 2 แถว `subductId = null` ผูกลูกค้าและสัญญา; (ข) พิมพ์จุดที่ไม่มีในทะเบียน → สร้าง route ใหม่ 1 ท่อใหญ่/3 ท่อย่อย และ `quantity: 4` → error ก่อนเขียนอะไร; (ค) revise ลดเหลือ 1 → เหลือรอระบุ 1 (ทั้งที่แถวเดิมที่ระบุท่อย่อยไว้ก่อนแล้วคงไว้ — ตั้งแถวหนึ่งให้มี subductId ในเทสต์แล้วเช็กว่ารอระบุถูกลบก่อน); (ง) `quantity: "1.5"`/`"0"` error; (จ) editRevision/deleteRevisionTx ไม่ชน FK (booking.serviceLineItemId ถูก SetNull แล้ว relink ใหม่); `cancel.int.test.ts`: ยกเลิกแล้ว booking ของสัญญาหาย + SubDuct ที่ไม่เหลือ booking = FREE, กลับมาใช้งานแล้วรอระบุกลับมา; ลบสัญญา (`deleteContractsTx`) ไม่พังเมื่อมี booking `subductId = null`
- [ ] **Step 2:** `npx vitest run src/lib/contracts src/lib/ducts` → FAIL เฉพาะเคสใหม่
- [ ] **Step 3:** implement ตาม Interfaces; ใช้ pattern เดียวกับ Fiber (ทุกแถวเขียนทีละแถว); ที่ `validate.ts` ให้ `conduitRouteId` เดินทางเหมือน `fiberSegmentId` (ฟอร์ม → ParsedLine → `serviceLineItem.create`)
- [ ] **Step 4:** รัน test ทั้งสองโฟลเดอร์ → PASS (ยกเว้น fail เดิมของ `audit.int.test.ts`); `npx tsc --noEmit`
- [ ] **Step 5:** commit `feat(ducts): สัญญาผูกจุดท่อ — สร้างรอระบุตามจำนวนท่อย่อย, คืนเมื่อยกเลิก/ลบ + test`

---

### Task 5: ฟอร์มสัญญา + ลิงก์จากหน้าสัญญา

**Files:**
- Modify: `src/lib/contracts/load-form.ts` (เพิ่ม `ductRoutes: RouteLite[]` จาก `loadRouteLites()` ใน `Promise.all` และใน type), `src/components/contracts/form/service-section.tsx` (ส่วน CONDUIT บรรทัด ~45-61, ~192-194, ~342-345), หน้าที่ส่ง prop `segments` ลงฟอร์ม (หาด้วย `grep -rn "segments=" src/app`), `src/lib/contracts/load-detail.ts` (select `conduitRouteId` ของรายการ), `src/lib/contracts/view.ts` (`LineItemRow.conduitRouteId`, `serviceHref`), `src/lib/contracts/view.test.ts`
- Test: `src/lib/contracts/view.test.ts`

**Interfaces:**
- Consumes: Task 4 `findDuctRoute`, `ParsedLine.conduitRouteId`; Task 3 `RouteLite`
- Produces: `serviceHref` สำหรับ `CONDUIT` → `/ducts/${conduitRouteId}` ถ้ามี, ไม่มี → `/ducts?contract=${contractId}` (เดิม)

- [ ] **Step 1:** แก้ test `view.test.ts` — เพิ่ม `serviceHref(ln("CONDUIT","a",null,1,null,1,"1",{ conduitRouteId: "r1" }), "c1") === "/ducts/r1"` และคงเคสเดิมที่ไม่มี id → `/ducts?contract=c1`; `npx vitest run src/lib/contracts/view.test.ts` → FAIL
- [ ] **Step 2:** implement `view.ts`/`load-detail.ts` → PASS
- [ ] **Step 3:** ฟอร์ม: รายการ CONDUIT ต้นทาง/ปลายทาง (ปลายทางไม่บังคับ) ใช้ `PointInput` + `findDuctRoute` จับคู่แล้วเติม `conduitRouteId` และ `distanceKm` อัตโนมัติ (เหมือน Fiber ที่ ~192-194); เมื่อไม่พบจุดแสดงข้อความ "จะสร้างจุดใหม่ในทะเบียนท่อเมื่อบันทึก"; ช่องจำนวนท่อย่อยแสดงเพดาน (ท่อใหญ่×3) เมื่อพบจุด; `conduitRouteId` ต้องอยู่ใน `ROW_ERROR_FIELDS`
- [ ] **Step 4:** `npx tsc --noEmit && npm run lint`
- [ ] **Step 5:** commit `feat(ducts): ฟอร์มสัญญาเลือกจุดท่อจากทะเบียน + ลิงก์จากหน้าสัญญา`

---

### Task 6: หน้า /ducts (รายการ, รายละเอียด, เพิ่ม/แก้ไข/ลบ)

**Files:**
- Modify: `src/app/(app)/ducts/page.tsx` (แทน ComingSoon; โครงเดียวกับ `src/app/(app)/fiber/page.tsx` — `connection()`, Suspense, `?q=`, `?r=`, `?contract=`; ปุ่ม "เพิ่มจุด" เฉพาะ KBT/TECH)
- Create: `src/app/(app)/ducts/actions.ts` (`createRoute`, `updateRoute`, `deleteRoute` — ใช้ `actorOf(["KBT","TECH"])` แบบ `fiber/actions.ts`, `parseRoute`, `auditedTransaction`, `refresh`/`redirect`; ข้อความ read-only: "สิทธิ์ของคุณดูข้อมูลได้อย่างเดียว — … ทำได้เฉพาะ กบท. และ กบข./กดส.")
- Create: `src/app/(app)/ducts/new/page.tsx`, `src/app/(app)/ducts/[id]/page.tsx`, `src/app/(app)/ducts/[id]/edit/page.tsx`
- Create: `src/components/ducts/` — `route-list.tsx` (ตารางแถวกดได้ทั้งแถว + แถบสรุปจุด/km/ท่อย่อยว่าง/ใช้งาน/รอระบุ ตามแบบ `segment-list.tsx`), `route-filters.tsx` (ค้นหา + เขต), `route-form.tsx` (ชื่อต้นทาง, ปลายทาง "เว้นว่าง = จุดเดียว", จังหวัด, อำเภอ, เขต, km, จำนวนท่อใหญ่ 1/2, หมายเหตุ), `duct-grid.tsx` (ท่อใหญ่ → ช่องท่อย่อย 3 ช่อง ลงสีตามสถานะ + ชื่อผู้ใช้), `pending-box.tsx` (กล่อง "รอระบุ" แยก ชื่อบริษัท + เลขสัญญา + จำนวน), `delete-route.tsx` (แบบ `delete-segment.tsx`), `skeleton.tsx`, `read-only.tsx` (หรือใช้ของ fiber ซ้ำถ้าข้อความทั่วไปพอ)

**Interfaces:**
- Consumes: Task 3 `createRouteTx/updateRouteTx/deleteRouteTx`, `listRoutes`, `loadRoute`; Task 2 `parseRoute`, `RouteListItem`, `totalsOf`, `SUBDUCT_STATUS_LABEL`
- Produces: เส้นทาง URL `/ducts`, `/ducts/new`, `/ducts/[id]`, `/ducts/[id]/edit`; `?contract=<id>` กรองจุดที่สัญญานั้นมี booking

- [ ] **Step 1:** actions + หน้า server component ตามแบบ fiber (EXEC เห็นข้อมูลแต่ไม่เห็นปุ่ม/ฟอร์มแก้ไข; หน้า new/edit redirect หรือแสดง banner ถ้าไม่มีสิทธิ์)
- [ ] **Step 2:** components ตามรายการด้านบน; สีใช้ token ของ `docs/DESIGN.md` (สถานะท่อย่อยใช้โทนเดียวกับ `core-tone.tsx`), ตารางรองรับจอเล็ก (การ์ดแบบ `segment-list.tsx`)
- [ ] **Step 3:** `npx tsc --noEmit && npm run lint && npx vitest run`
- [ ] **Step 4:** commit `feat(ducts): หน้า /ducts รายการ รายละเอียด เพิ่ม/แก้ไข/ลบจุดท่อ`

---

### Task 7: ตรวจในเบราว์เซอร์ + เอกสาร + PR

**Files:**
- Modify: `docs/PLAN.md` (แทนแถว `/ducts` ที่ "ยังไม่ได้ตรวจ" เป็นสถานะจริง + ระยะถัดไป: เขตระบุท่อย่อย/จอง/ไฟล์/ระยะเวลาจอง), `AGENTS.md` ส่วน "Agent notes", `docs/REQUIREMENTS.md` §3/§7 (ปลายทางไม่บังคับ, รอระบุ = `DuctBooking` ไม่มีท่อย่อย)

- [ ] **Step 1:** ตั้ง worktree ตามบันทึกใน AGENTS.md (junction `node_modules`, copy `.env`, `turbopack.root: "D:/"` ชั่วคราว **ห้าม commit**) แล้ว `npm run build` + start prod พอร์ตอื่น (ห้ามหยุด dev :3000)
- [ ] **Step 2:** ในเบราว์เซอร์: เพิ่มจุดเดียว + จุดมีปลายทาง (ใช้ชื่อตัวอย่างที่ชัดว่าเป็นตัวอย่าง), ตรวจตาราง/กรองเขต/ค้นหา, สร้างสัญญาที่มีรายการท่อ 2 ท่อย่อยแล้วเห็นกล่อง "รอระบุ" ในหน้าจุด, ยกเลิกสัญญาแล้วรอระบุหาย, ลบจุดที่ถูกอ้างอิงแล้วถูกซ่อน, สลับเป็นผู้ใช้ EXEC เห็นแบบอ่านอย่างเดียว, ย่อจอมือถือ; ลบข้อมูลทดสอบที่สร้างทิ้ง
- [ ] **Step 3:** `npx tsc --noEmit && npm run lint && npx vitest run` ผ่านทั้งหมด (รายงานเคส fail เดิมของ `audit.int.test.ts` ตามจริง)
- [ ] **Step 4:** อัปเดตเอกสาร 3 ไฟล์ข้างบน (CLAUDE.md กำหนดให้ทุกครั้ง)
- [ ] **Step 5:** รอผู้ใช้สั่ง → commit ภาษาไทยละเอียดบน branch ของ session นี้ → push `origin` และ `backup` → เปิด PR เข้า `main` (gh portable ที่ `%LOCALAPPDATA%\Programs\gh-cli\bin\gh.exe`) แล้ว `get_status`/`bind_pr` ตามกติกา
