# ทะเบียนเส้นทาง Bandwidth Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ทำให้ "เส้นทาง Bandwidth" เป็นข้อมูลของตัวเอง (จุดเดียว หรือ ต้นทาง→ปลายทาง) ใช้ร่วมกันได้หลายสัญญา และให้ `/bandwidth` + หน้ารายละเอียดทำงานบนเส้นทางนี้ (เพิ่ม/แก้ไข/ลบเส้นทางและ port) แทนการดึงวงจรจากข้อความในสัญญา

**Architecture:** ทำตามท่อร้อยสาย (`ConduitRoute` + `ServiceLineItem.conduitRouteId` + `resolveDuctRoutesTx`): ตาราง `BandwidthRoute`, `ServiceLineItem.bandwidthRouteId`, `BandwidthPort.routeId`; ฟอร์มสัญญาผูก/สร้างเส้นทางตอนบันทึก; backfill เป็นฟังก์ชัน TypeScript รันซ้ำได้; หน้าจอใหม่ใช้ pattern เดียวกับ `/fiber` และ `/ducts`

**Tech Stack:** Next.js 16 (App Router, Cache Components), Prisma 7 + PostgreSQL, Tailwind 4, vitest (unit + int test ที่ rollback ด้วย `auditedTransaction`)

**Spec:** `docs/superpowers/specs/2026-11-26-bandwidth-routes-design.md` (อ่านหัวข้อ 5 และ 9 ประกอบทุก task)

## Global Constraints
- ทุกการเขียนผ่าน `auditedTransaction` (audit log ใน transaction เดียวกัน, เขียนทีละแถว); ห้ามเขียนทับสัญญา — เปลี่ยนเส้นทางของรายการ = ฉบับแก้ไขใหม่ (REQUIREMENTS §5)
- ห้ามแตะสูตรค่าบริการ `src/lib/billing` (Bandwidth = Mbps จริง ÷ 2 × อัตรา)
- UI ภาษาไทย, ฟอนต์ Anuphan, สีตาม token ใน `docs/DESIGN.md`; เงินเป็น Decimal
- สิทธิ์: เส้นทาง/port = KBT + TECH แก้ได้, EXEC ดูอย่างเดียว; แก้สัญญา = KBT เท่านั้น
- เส้นทาง A→B = B→A (ไม่สนทิศทาง/ตัวพิมพ์/ช่องว่าง); จุดเดียว = key ของต้นทางอย่างเดียว
- migration ตั้งชื่อตามหลัง `20261123140000_ducts_documents`; ไฟล์ในโฟลเดอร์เป็น CRLF (แก้ด้วย Edit tool หรือสคริปต์ที่ normalise `\r\n`)
- ทุก task จบด้วย `npx tsc --noEmit`, `npx eslint <ไฟล์ที่แตะ>`, vitest ที่เกี่ยวข้องผ่าน; commit ภาษาไทยละเอียด (ทำอะไร/ทำไม/ข้อควรรู้/ที่ยังไม่ทำ) ลงท้าย `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; อัปเดต `docs/PLAN.md` + `AGENTS.md` "บันทึกการทำงาน" ก่อน commit ของแต่ละ task; commit เฉพาะเมื่อผู้ใช้สั่ง (ตามกติกาโปรเจกต์) — task จบแล้วรอสั่ง
- ทำงานใน worktree `D:\Fiberdata-bw-routes` (branch `feat/bandwidth-routes`) ห้าม `git switch` ในโฟลเดอร์หลัก; build ตรวจเบราว์เซอร์: junction `node_modules` + copy `.env` + `turbopack.root: "D:/"` ชั่วคราว (ห้าม commit) + `next start -p 3005`
- `prisma generate` + `next typegen` ต้องรันหลังแก้ schema/เพิ่มหน้า ก่อน `tsc`

## Review Focus
1. รายการ BANDWIDTH ที่ปลายทางว่าง (จุดเดียว) กับเส้นทางที่ origin เดียวกันแต่มีปลายทาง ต้องเป็นคนละเส้นทาง (key ต่างกัน) — Task 1
2. รัน backfill ซ้ำต้องไม่สร้างเส้นทาง/เปลี่ยน port ซ้ำ และ port ที่จับคู่ไม่ได้ต้องไม่ถูกลบ — Task 2
3. เส้นทางที่ถูกซ่อนต้องถูกนำกลับมาใช้เมื่อสัญญาใหม่จับคู่ key เดียวกัน และเพิ่ม port ในเส้นทางที่ซ่อนต้องถูกปฏิเสธ — Task 3, 4
4. ลบสัญญา/คู่สัญญาแล้ว port ต้องไม่ชี้สัญญาที่หายไป แต่ยังชี้เส้นทางเดิม — Task 4
5. ฉบับแก้ไขใหม่ของสัญญาต้องคง `bandwidthRouteId` ของรายการเดิม และเปลี่ยนชื่อเส้นทางต้องไม่แก้ข้อความในสัญญา — Task 5

---

### Task 1: Schema, migration และ route key

**Files:**
- Modify: `prisma/schema.prisma` (เพิ่ม `model BandwidthRoute`, `ServiceLineItem.bandwidthRouteId`, `BandwidthPort.routeId`)
- Create: `prisma/migrations/20261126090000_bandwidth_routes/migration.sql` (สร้างด้วย `npx prisma migrate dev --create-only --name bandwidth_routes` แล้วตรวจ SQL)
- Create: `src/lib/bandwidth/route-key.ts`
- Test: `src/lib/bandwidth/route-key.test.ts`

**Interfaces:**
- Produces: `bandwidthRouteKey(origin: string, destination: string | null): string`; `findBandwidthRoute<T extends { origin: string; destination: string | null }>(routes: T[], origin: string, destination: string | null): T | null`; Prisma model `BandwidthRoute { id, origin, destination?, originSiteId?, destinationSiteId?, regionId?, province?, district?, note?, createdAt, updatedAt, deletedAt? }` พร้อม relations (`originSite`/`destinationSite` → `Site`, `region` → `Region`, `lineItems`, `ports`); `ServiceLineItem.bandwidthRouteId String?`; `BandwidthPort.routeId String?` + `@@index([routeId])`

- [ ] **Step 1: Write the failing test** ใน `route-key.test.ts`: `it("A→B เท่ากับ B→A และไม่สนช่องว่าง/ตัวพิมพ์")` (`bandwidthRouteKey("สถานี ก","สถานี ข") === bandwidthRouteKey(" สถานี  ข","สถานี ก ")`), `it("จุดเดียวไม่ชนกับเส้นทางที่มีปลายทาง")` (`bandwidthRouteKey("ก", null) !== bandwidthRouteKey("ก","ข")` และ `bandwidthRouteKey("ก","") === bandwidthRouteKey("ก", null)`), `it("findBandwidthRoute หาเจอทั้งสองทิศ และคืน null เมื่อไม่มี")`
- [ ] **Step 2: Run** `npx vitest run src/lib/bandwidth/route-key.test.ts` — Expected: FAIL (module not found)
- [ ] **Step 3: Implement** ใน `route-key.ts` โดยใช้ `normNode`/`routeKey` จาก `@/lib/contracts/routes` (เหมือน `ductRouteKey` ใน `src/lib/ducts/compute.ts`)
- [ ] **Step 4: Edit schema** ตามที่ระบุใน Interfaces (FK `onDelete` ใช้ค่าเริ่มต้น; `originSiteId`/`destinationSiteId` ไม่บังคับ); `npx prisma migrate dev --create-only --name bandwidth_routes` ตรวจว่า SQL มีแค่ CREATE TABLE/ALTER TABLE ADD COLUMN/INDEX/FK แล้ว `npx prisma migrate deploy` กับ dev DB และ `npx prisma generate`
- [ ] **Step 5: Run** route-key test PASS; `npx tsc --noEmit` ไม่มี error
- [ ] **Step 6: อัปเดต PLAN/AGENTS แล้วรอผู้ใช้สั่ง commit** (`feat(bandwidth): schema ทะเบียนเส้นทาง Bandwidth + routeKey`)

### Task 2: Backfill เส้นทางจากรายการเดิม

**Files:**
- Create: `src/lib/bandwidth/backfill.ts`, `scripts/backfill-bandwidth-routes.ts`
- Modify: `package.json` (เพิ่ม script `"db:backfill-bw-routes"` — รูปแบบเดียวกับ script `db:seed`), `README.md` (ขั้นตอนตั้งเครื่อง: หลัง `migrate deploy` รัน backfill)
- Test: `src/lib/bandwidth/backfill.int.test.ts`

**Interfaces:**
- Consumes: Task 1 (`bandwidthRouteKey`, model `BandwidthRoute`)
- Produces: `backfillBandwidthRoutesTx(tx: TX): Promise<{ routes: number; lines: number; ports: number; unmatchedPorts: number }>` — idempotent

- [ ] **Step 1: Write failing int test** (แบบ `src/lib/ducts/contract.int.test.ts`: `rolledBack` + `Rollback`, `describe.skipIf(!reachable)`): `it("สร้างเส้นทางหนึ่งเส้นต่อ key ที่ไม่ซ้ำ และผูก bandwidthRouteId ให้ทุกรายการ")` (สร้างสัญญา 2 ฉบับที่มี A→B กับ B→A ด้วย `createContractTx` + `emptyLine("BANDWIDTH")` แล้วเคลียร์ `bandwidthRouteId` ผ่าน `tx.serviceLineItem.updateMany` ก่อนเรียก backfill; คาด `routes` +1 และทุกรายการชี้ id เดียวกัน), `it("ย้าย port ด้วย contractId + key ไม่สนทิศทาง และ port ที่จับไม่ได้คง routeId = null")`, `it("รันซ้ำไม่สร้างเส้นทางหรือเปลี่ยนผลเพิ่ม")` (ครั้งที่สองคืน `routes: 0, lines: 0, ports: 0`), `it("ใช้ชื่อของรายการที่เก่าสุด ผูกสถานที่ด้วย siteKey และเขตจากสัญญา")`
- [ ] **Step 2: Run** `npx vitest run src/lib/bandwidth/backfill.int.test.ts` — Expected: FAIL
- [ ] **Step 3: Implement `backfillBandwidthRoutesTx`**: โหลดรายการ BANDWIDTH ที่ `bandwidthRouteId = null` เรียงจากสัญญา/ฉบับเก่าสุด, จัดกลุ่มด้วย `bandwidthRouteKey`, ใช้เส้นทางที่มีอยู่แล้ว (ไม่ซ่อน, key ตรง) ก่อนสร้างใหม่, เขียนทีละแถวผ่าน `tx` (ให้ audit log ครบ); `originSiteId`/`destinationSiteId` จาก `siteKeyMap`+`siteKey` (`src/lib/bandwidth/circuits.ts`, `src/lib/sites/validate.ts`); `regionId` จาก `Contract.regionId`; port ที่ `routeId = null` และมี `contractId` + `lineOrigin`: หาเส้นทางจาก `bandwidthRouteKey(lineOrigin, lineDestination)` ในเส้นทางที่รายการของสัญญานั้นชี้อยู่
- [ ] **Step 4: Script** `scripts/backfill-bandwidth-routes.ts` เปิด `db` + `auditedTransaction({ actor: "backfill", role: "KBT", reason: "ย้ายเส้นทาง Bandwidth" }, backfillBandwidthRoutesTx)` พิมพ์ตัวเลขผลลัพธ์ (รูปแบบเดียวกับ `prisma/seed.ts` ในการเปิด client/โหลด env)
- [ ] **Step 5: Run** int test PASS; รันสคริปต์กับสำเนา DB ก่อน (`pg_dump` ของ dev DB) ตรวจว่า 27 วงจรเดิมกลายเป็นเส้นทางและ `unmatchedPorts` = 0 ในข้อมูลปัจจุบัน (ยังไม่มี port) แล้วจึงรันกับ dev DB
- [ ] **Step 6: อัปเดต PLAN/AGENTS/README แล้วรอสั่ง commit**

### Task 3: Validate + บันทึกเส้นทาง (สร้าง/แก้/ลบ)

**Files:**
- Modify: `src/lib/bandwidth/validate.ts` (เพิ่ม `RouteInput`, `parseRoute`), `src/lib/bandwidth/save.ts` (เพิ่ม `createRouteTx`, `updateRouteTx`, `deleteRouteTx`), `src/app/(app)/bandwidth/actions.ts` (เพิ่ม `createRoute`, `updateRoute`, `deleteRoute`)
- Test: `src/lib/bandwidth/validate.test.ts`, `src/lib/bandwidth/save.int.test.ts`

**Interfaces:**
- Consumes: Task 1
- Produces: `type RouteInput = { origin: string; destination: string | null; originSiteId: string | null; destinationSiteId: string | null; regionId: string | null; province: string | null; district: string | null; note: string | null }`; `parseRoute(src: Source): Parsed<RouteInput>` (ต้นทางบังคับ ≤200 ตัว, ปลายทางไม่บังคับ, ปลายทางเท่ากับต้นทาง = error, หมายเหตุ ≤500); `createRouteTx(tx: TX, d: RouteInput, actor: string): Promise<Saved<{ id: string }>>`; `updateRouteTx(tx: TX, id: string, d: RouteInput): Promise<Saved>`; `deleteRouteTx(tx: TX, id: string): Promise<Saved<{ hidden: boolean }>>`; server actions `createRoute(_prev: FormState, fd: FormData): Promise<FormState>` (สำเร็จ → `redirect(`/bandwidth/routes/${id}`)`), `updateRoute(id: string, _prev: FormState, fd: FormData)`, `deleteRoute(id: string): Promise<FormState>` (สำเร็จ → `redirect("/bandwidth")`)

- [ ] **Step 1: Write failing tests** — unit: `parseRoute` ต้นทางว่าง → `errors.origin`; ปลายทาง = ต้นทาง (ไม่สนช่องว่าง/ตัวพิมพ์) → `errors.destination`; ปลายทางว่าง → `destination: null`. int (rolledBack): `it("สร้างเส้นทาง key ซ้ำกับที่มีอยู่ → error ไม่สร้างซ้ำ")`; `it("แก้ชื่อให้ key ชนเส้นทางอื่น → error")`; `it("สร้างแล้วเส้นทางที่ซ่อนอยู่ key เดียวกันถูกนำกลับมา (deletedAt = null)")`; `it("ลบเส้นทางที่ไม่มีอ้างอิง = ลบจริง (hidden: false)")`; `it("ลบเส้นทางที่มีรายการสัญญาหรือ port อ้าง = ซ่อน (hidden: true)")`; `it("ผูกสถานที่ที่ไม่มีอยู่ → error originSiteId")`
- [ ] **Step 2: Run** `npx vitest run src/lib/bandwidth` — Expected: FAIL
- [ ] **Step 3: Implement** ตามสัญญา Interfaces; ตรวจ key ซ้ำในโค้ดด้วย `findBandwidthRoute` กับเส้นทางทั้งหมด (รวมที่ซ่อน — ถ้าซ่อนอยู่ให้ revive แทน error สำหรับ `createRouteTx`); actions ใช้ `editor()` และ `auditedTransaction({ ...actor, reason })` เหมือน `createDevice`/`deleteDevice` เดิม
- [ ] **Step 4: Run** tests PASS
- [ ] **Step 5: อัปเดต PLAN/AGENTS แล้วรอสั่ง commit**

### Task 4: port ผูกเส้นทาง (`routeId`)

**Files:**
- Modify: `src/lib/bandwidth/validate.ts` (`PortInput` เพิ่ม `routeId: string | null`; `parsePort` อ่านฟิลด์ `routeId`; เลิกเขียน `lineOrigin/lineDestination` ใหม่ — คงชนิดไว้อ่านอย่างเดียว), `src/lib/bandwidth/save.ts` (`setPortTx` + `portErrors`), `src/lib/contracts/delete.ts` (บรรทัดที่ล้าง `bandwidthPort` ตามสัญญา/คู่สัญญา), `src/app/(app)/bandwidth/actions.ts` (แทน `saveCircuitPort` ด้วย `saveRoutePort`)
- Test: `src/lib/bandwidth/save.int.test.ts`, `src/lib/contracts/audit.int.test.ts` หรือไฟล์ int ของ delete ที่มีอยู่ (หาด้วย `grep -l deleteContractsTx src/lib/contracts/*.test.ts`)

**Interfaces:**
- Consumes: Task 1, 3
- Produces: `setPortTx(tx, deviceId, portNo, d: PortInput, actor)` ตรวจ: `routeId` (ถ้าใส่) ต้องมีและไม่ซ่อน; ถ้ามี `contractId` ต้องมีรายการ BANDWIDTH ในฉบับล่าสุดของสัญญานั้นที่ `bandwidthRouteId = routeId`; `ownerCustomerId` ต้องเป็นคู่สัญญาของสัญญานั้น (ตรรกะเดิมใน `portErrors`); `saveRoutePort(routeId: string, isNew: boolean, _prev: FormState, fd: FormData): Promise<FormState>` — เลือก `contractId` จากฟอร์ม (สัญญาที่ใช้เส้นทางนี้; มีฉบับเดียวฝั่งฟอร์มเลือกให้) แล้วกำหนด `ownerType = "CUSTOMER"` + `ownerCustomerId` จากสัญญา, ใช้ `routeId` จาก argument; ไม่ใส่สัญญา = port ของเส้นทางโดยไม่มีสัญญา (ต้องมี `ownerType` PEA/OTHER ตามเดิม)

- [ ] **Step 1: Write failing int tests** (rolledBack): `it("setPort ปฏิเสธเส้นทางที่ไม่มี/ถูกซ่อน")`, `it("setPort ปฏิเสธสัญญาที่ไม่มีรายการชี้เส้นทางนี้")`, `it("setPort ปฏิเสธ ownerCustomerId ที่ไม่ใช่คู่สัญญาของสัญญา")`, `it("port ของ กฟภ. ผูกเส้นทางได้โดยไม่มีสัญญา")`, `it("ลบสัญญา → port ล้าง contractId แต่คง routeId")`, `it("ลบคู่สัญญา → port ของคู่สัญญานั้นถูกลบ (ตามเดิม)")`
- [ ] **Step 2: Run** — Expected: FAIL
- [ ] **Step 3: Implement** ตามสัญญา; ใน `delete.ts` เปลี่ยน `updateMany` เป็น `data: { contractId: null }` (ไม่ล้าง `routeId`; legacy `lineOrigin/lineDestination` ล้างต่อได้เพื่อไม่ค้าง)
- [ ] **Step 4: Run** `npx vitest run src/lib/bandwidth src/lib/contracts` PASS (ยกเว้นข้อ "ยกเลิกสัญญา" ของ `audit.int.test.ts` ที่ล้มจาก dev DB อยู่ก่อนแล้ว)
- [ ] **Step 5: อัปเดต PLAN/AGENTS แล้วรอสั่ง commit**

### Task 5: ฟอร์มสัญญาผูก/สร้างเส้นทาง Bandwidth

**Files:**
- Modify: `src/lib/contracts/validate.ts` (ฟิลด์ `bandwidthRouteId` ใน `LineDraft`/`ParsedLine`/`emptyLine`/parser — รูปแบบเดียวกับ `conduitRouteId` บรรทัด ~32/76/234/318), `src/lib/contracts/draft.ts`, `src/lib/contracts/load-detail.ts`, `src/lib/contracts/save.ts` (เรียก `bandwidthRouteErrors` + `resolveBandwidthRoutesTx` ที่เดียวกับ `ductRouteErrors`/`resolveDuctRoutesTx` ทั้ง 3 จุด: สร้าง, revise, แก้ไขฉบับล่าสุด), `src/lib/contracts/load-form.ts` (`bandwidthRoutes: RouteLite[]`), `src/components/contracts/form/service-section.tsx` + `contract-form.tsx` (ตัวเลือกเส้นทางสำหรับรายการ BANDWIDTH แบบเดียวกับท่อ: เลือกจากทะเบียนหรือพิมพ์ต้นทาง/ปลายทางแล้วจับคู่อัตโนมัติ), `src/lib/contracts/view.ts` (ลิงก์ชื่อเส้นทาง BANDWIDTH → `/bandwidth/routes/${bandwidthRouteId}`)
- Create: `src/lib/bandwidth/contract.ts`
- Test: `src/lib/bandwidth/contract.int.test.ts`

**Interfaces:**
- Consumes: Task 1, 3
- Produces: `bandwidthRouteErrors(tx: TX, rev: ParsedRevision): Promise<FieldErrors>` (`bandwidthRouteId` ที่ระบุแต่ไม่มี/ซ่อน → `errors["phases.{pi}.lines.{li}.bandwidthRouteId"]`); `resolveBandwidthRoutesTx(tx: TX, rev: ParsedRevision, ctx: { regionId: string | null; contractNo: string }): Promise<ParsedRevision>` (จับคู่ด้วย `findBandwidthRoute` หรือสร้างเส้นทางใหม่ ผูกสถานที่ด้วย `siteKey`, `note: "สร้างจากสัญญา <contractNo>"`; เส้นทางที่ซ่อนถูก revive); `type RouteLite` ของ Bandwidth = `{ id: string; origin: string; destination: string | null; regionCode: string | null }`

- [ ] **Step 1: Write failing int tests** (rolledBack, แบบ `ducts/contract.int.test.ts`): `it("บันทึกสัญญาที่มีรายการ BANDWIDTH ใหม่ → สร้างเส้นทางและผูก id")`; `it("สัญญาสองฉบับ A→B และ B→A ใช้เส้นทางเดียวกัน")`; `it("revise คง bandwidthRouteId ของรายการเดิมและไม่แก้ข้อความต้นทาง/ปลายทางในฉบับเก่า")` (แก้ชื่อเส้นทางด้วย `updateRouteTx` แล้วข้อความ `ServiceLineItem.origin` ของฉบับเดิมต้องเท่าเดิม); `it("bandwidthRouteId ที่ไม่มีอยู่ → error ตามฟิลด์")`; `it("เส้นทางที่ซ่อนถูกนำกลับมาใช้เมื่อสัญญาใหม่จับคู่ key เดียวกัน")`
- [ ] **Step 2: Run** `npx vitest run src/lib/bandwidth/contract.int.test.ts` — Expected: FAIL
- [ ] **Step 3: Implement** `contract.ts` ตาม `src/lib/ducts/contract.ts` (`loadLites`, `ductRouteErrors`, `resolveDuctRoutesTx`) แล้วต่อสาย 3 จุดใน `save.ts`; `validate.ts`: `bandwidthRouteId` เก็บเฉพาะเมื่อ `serviceType === "BANDWIDTH"`
- [ ] **Step 4: Form** — ใน `service-section.tsx` รายการ BANDWIDTH ใช้ตัวเลือกเส้นทางแบบเดียวกับที่ท่อใช้ (`findDuctRoute` → `findBandwidthRoute`; เลือกแล้วคัดลอก origin/destination ลงรายการ; พิมพ์เองแล้วจับคู่ได้แสดงว่า "ใช้เส้นทางเดิม")
- [ ] **Step 5: Run** int tests + `npx vitest run src/lib/contracts` PASS; ตรวจในเบราว์เซอร์: สร้าง/แก้สัญญาที่มีรายการ BANDWIDTH แล้วเห็นลิงก์ไปหน้าเส้นทาง
- [ ] **Step 6: อัปเดต PLAN/AGENTS แล้วรอสั่ง commit**

### Task 6: Loader เส้นทาง + หน้า `/bandwidth` (ตารางเส้นทาง + เพิ่มเส้นทาง)

**Files:**
- Create: `src/lib/bandwidth/load-routes.ts`, `src/components/bandwidth/route-list.tsx`, `src/components/bandwidth/route-form.tsx`
- Modify: `src/app/(app)/bandwidth/page.tsx`, `src/components/bandwidth/device-filters.tsx` (ชื่อ/คำค้นให้ตรงเส้นทาง), `src/components/bandwidth/circuit-list.tsx` (ลบหรือแทนด้วย `route-list.tsx`)
- Delete: `src/lib/bandwidth/load-circuits.ts` เมื่อไม่มีที่ใช้ (ย้าย `getCircuit`-ส่วนที่ยังใช้ไป Task 7)
- Test: `src/lib/bandwidth/load-routes.int.test.ts`

**Interfaces:**
- Consumes: Task 1, 3, 4
- Produces: `listRoutes(query: { q?: string; region?: string; contract?: string }): Promise<RouteRow[]>` โดย `RouteRow = { id; origin; destination: string | null; region: RegionRef | null; province: string | null; contracts: { id: string; contractNo: string; companyName: string }[]; portsUsed: number; devices: number; sitesLinked: boolean }` — ไม่รวมเส้นทางที่ซ่อน และ "สัญญา" นับเฉพาะสัญญาที่ไม่ยกเลิกซึ่งฉบับล่าสุดมีรายการชี้เส้นทางนี้ (`devices` = อุปกรณ์ที่สถานที่ต้นทาง/ปลายทางที่ผูกแล้ว); `RouteTotals` ใช้ `loadDeviceTotals()` เดิม + จำนวนเส้นทาง/เส้นทางที่ยังไม่มี port; `RouteFormButton({ options: { sites: {id: string; name: string}[]; regions: RegionRef[] } })`; ปุ่มหลักหน้า = "เพิ่มเส้นทาง" (KBT+TECH)

- [ ] **Step 1: Write failing int test**: `it("listRoutes นับสัญญาที่ไม่ยกเลิก/ฉบับล่าสุดเท่านั้น และไม่รวมเส้นทางที่ซ่อน")`, `it("listRoutes กรองด้วย q (ต้นทาง/ปลายทาง/เลขสัญญา/ชื่อบริษัท) เขต และ contract")`
- [ ] **Step 2: Run** — Expected: FAIL
- [ ] **Step 3: Implement** loader; `route-list.tsx` = รูปแบบแถวกดได้ทั้งแถวเดียวกับ `circuit-list.tsx` ปัจจุบัน (`<Link>` เดียว ไม่มีลิงก์ซ้อน ไปที่ `/bandwidth/routes/${id}`; จุดเดียวแสดงเฉพาะต้นทาง "(จุดเดียว)"; คอลัมน์ เส้นทาง, เขต, สัญญา (n ฉบับ + เลขสัญญาแรก), port ที่ใช้, อุปกรณ์, chevron; empty-state และท้ายตารางแบบ Fiber); `route-form.tsx`: แผงข้าง (`SidePanel`) เลือก จุดเดียว/ต้นทาง→ปลายทาง, ต้นทาง/ปลายทางเป็นข้อความ + ช่อง "สถานที่" เลือกจากทะเบียนต่อปลาย (เดาจาก `siteKey` ให้ก่อน), เขต/จังหวัด/อำเภอ/หมายเหตุ ผูก `createRoute`/`updateRoute`; ใช้ซ้ำสำหรับแก้ไขในหน้ารายละเอียด (prop `initial`/`routeId`)
- [ ] **Step 4: Run** int test PASS; build + ตรวจ `/bandwidth` ที่ 1400px: ตารางเดียว กดทั้งแถว ปุ่ม "เพิ่มเส้นทาง" สร้างแล้วพาไปหน้าเส้นทาง
- [ ] **Step 5: อัปเดต PLAN/AGENTS แล้วรอสั่ง commit**

### Task 7: หน้ารายละเอียดเส้นทาง `/bandwidth/routes/[id]`

**Files:**
- Create: `src/app/(app)/bandwidth/routes/[id]/page.tsx`, `src/components/bandwidth/route-ports.tsx`
- Modify/Move: `getRoute` ใน `src/lib/bandwidth/load-routes.ts`; ย้าย `loadAssignDevices` (จาก `load-circuits.ts`) ไป `load-routes.ts` เพิ่ม `routeId` ของแต่ละ port; `src/components/bandwidth/circuit-ports.tsx` → เปลี่ยนชื่อเป็น `route-ports.tsx` และปรับให้ใช้ `saveRoutePort`
- Delete: `src/app/(app)/bandwidth/circuits/` (หน้าเดิม) เมื่อหน้าใหม่ใช้งานได้
- Test: `src/lib/bandwidth/load-routes.int.test.ts` (เพิ่ม)

**Interfaces:**
- Consumes: Task 3–6 (`updateRoute`, `deleteRoute`, `saveRoutePort`, `RouteFormButton`, `clearPort`)
- Produces: `getRoute(id: string): Promise<RouteDetail | null>` โดย `RouteDetail = RouteRow & { originSite: {id; name} | null; destinationSite: {id; name} | null; ends: { role: "ต้นทาง" | "ปลายทาง"; name: string; siteId: string | null }[]; contracts: { id; contractNo; status; companyName; customerId; revisionNo; signedDate; startDate; endDate; mbps: string | null; circuitCount: number | null; monthly: string; sharedWith: string[] }[]; ports: { deviceId; deviceName; siteName; portNo; contractId: string | null; serviceType; serviceTypeOther; note; updatedBy; updatedAt }[] }` (เฉพาะ port ที่ `routeId` ตรง); หน้าไม่แสดงเส้นทางที่ซ่อน (`notFound()`)

- [ ] **Step 1: Write failing int test**: `it("getRoute คืนสัญญาที่ใช้ร่วม (sharedWith) และ port ของเส้นทางนี้เท่านั้น")`, `it("getRoute คืน null สำหรับเส้นทางที่ซ่อน")`
- [ ] **Step 2: Run** — Expected: FAIL
- [ ] **Step 3: Implement loader + หน้า** layout แบบ Fiber: ซ้ายตาราง port (`RoutePorts` — พฤติกรรมเดียวกับ `CircuitPorts` ปัจจุบัน: เลือกอุปกรณ์ที่ต้นทาง/ปลายทางที่ผูกแล้ว, ช่องเข้ม = เส้นทางนี้/ม่วงอ่อน = อื่น/ขาว = ว่าง, แผงข้างเพิ่ม/แก้/ลบ, ฟอร์ม port มีช่องเลือกสัญญาจากสัญญาที่ใช้เส้นทางนี้), ขวาการ์ด "สัญญาที่ใช้เส้นทางนี้" (รูปแบบ `Contracts` ของ `/fiber/[id]` รวม "ใช้ร่วมกับ …") และการ์ด "ข้อมูลเส้นทาง" (ต้นทาง/ปลายทางพร้อมลิงก์ `/sites/[id]` ถ้าผูกแล้วหรือปุ่ม "เชื่อมสถานที่" ที่เปิดฟอร์มแก้ไข, เขต, จังหวัด/อำเภอ, หมายเหตุ); ปุ่มหัวหน้า: เพิ่มอุปกรณ์ (`DeviceFormButton` + `siteChoices` เฉพาะปลายที่ผูกแล้ว, ถ้าไม่มีปลายผูกเลยใช้รายการสถานที่ทั้งระบบ, ค่าเริ่มต้น Access Switch), แก้ไข (`RouteFormButton`), ลบ (`ConfirmDelete` + `deleteRoute`; ข้อความบอกว่าซ่อนหรือลบจริง); EXEC เห็นอย่างเดียว
- [ ] **Step 4: Run** int test PASS; build + ตรวจ: เปิดเส้นทาง → เพิ่มอุปกรณ์ → เห็นตาราง 48 ช่อง → กำหนด/แก้/ลบ port (ใช้อุปกรณ์ทดสอบบน DB ชั่วคราวหรือถามผู้ใช้ก่อนเขียน dev DB)
- [ ] **Step 5: อัปเดต PLAN/AGENTS แล้วรอสั่ง commit**

### Task 8: ลิงก์ข้ามหน้า, ล้างของเก่า, เอกสาร

**Files:**
- Modify: `src/app/(app)/contracts/[id]/page.tsx` + `src/components/contracts/detail/service-tables.tsx` (ชื่อเส้นทาง/port ลิงก์ด้วย `bandwidthRouteId`; เลิกใช้ `loadLinePoints`/`bwPoints` เมื่อไม่มีที่ใช้), `src/app/(app)/bandwidth/devices/[id]/page.tsx` + `src/components/bandwidth/port-grid.tsx` (port ที่มี `routeId` ลิงก์ไปหน้าเส้นทาง; port ที่ `routeId = null` แต่มี `lineOrigin` แสดง "ยังไม่ผูกเส้นทาง" พร้อมปุ่มกำหนดเส้นทางด้วยมือผ่านฟอร์ม port เดิมที่เพิ่มช่อง `routeId`), `src/app/(app)/bandwidth/[id]/page.tsx` (หน้าจุด: รายการวงจรเปลี่ยนเป็นรายการเส้นทางที่ปลายผูกสถานที่นี้ ใช้ `RouteList`), `src/lib/bandwidth/load-points.ts` (`circuits` → `routes`), `src/lib/bandwidth/circuits.ts` (ลบ `contractCircuits`/`pointIdFor` ที่ไม่มีผู้ใช้; คง `siteKeyMap`), `docs/PLAN.md`, `AGENTS.md`, `README.md`
- Test: `src/lib/bandwidth/load-points.test.ts` (ปรับตามชนิดใหม่)

**Interfaces:**
- Consumes: Task 1–7

- [ ] **Step 1: ค้นหาที่ยังอ้างของเก่า** `grep -rn "contractCircuits\|loadLinePoints\|listCircuits\|getCircuit\|/bandwidth/circuits\|CircuitList\|lineOrigin" src` แล้วไล่แก้ทีละจุดจนเหลือเฉพาะ legacy ที่ตั้งใจ (`lineOrigin/lineDestination` ใน schema/`delete.ts`/การแสดง "ยังไม่ผูกเส้นทาง")
- [ ] **Step 2: Run** `npx tsc --noEmit && npx eslint src && npx vitest run` — Expected: ผ่านทั้งหมด (ยกเว้นข้อ "ยกเลิกสัญญา" ใน `audit.int.test.ts` ที่ล้มจาก dev DB อยู่ก่อน)
- [ ] **Step 3: ตรวจเบราว์เซอร์ทั้งชุด** (build ตามหมายเหตุใน Global Constraints): `/bandwidth` (ตาราง/ค้นหา/กรองเขต/เพิ่มเส้นทาง), หน้าเส้นทาง, หน้าสัญญา (ลิงก์), หน้าอุปกรณ์/สถานที่/จุด, ฟอร์มสัญญา BANDWIDTH
- [ ] **Step 4: เอกสาร** — `docs/PLAN.md` (ประวัติ + สถานะงาน + todo ที่เหลือ: ลบคอลัมน์ legacy ของ port, ให้ KBT แก้ route จากหน้าสัญญา ฯลฯ), `AGENTS.md` บันทึกการทำงาน, `README.md` ขั้นตอนตั้งเครื่อง (`migrate deploy` → `npm run db:backfill-bw-routes` → `db:seed`/dev)
- [ ] **Step 5: รอผู้ใช้สั่ง commit/PR** (แนะนำแยก commit ต่อ task; เปิด PR เข้า `main` push `origin` + `backup`)

---

## Self-review (ทำแล้ว)
- **Spec coverage:** master route + สถานที่ผูก (T1,3), `bandwidthRouteId` (T1,5), ฟอร์มสัญญา (T5), `BandwidthPort.routeId` + กฎ port (T4), backfill TS (T2), `/bandwidth` ตารางเส้นทาง + เพิ่มเส้นทาง (T6), หน้ารายละเอียด + สัญญาที่ใช้ร่วม + ตาราง port + เพิ่มอุปกรณ์ (T7), ลิงก์ข้ามหน้า/legacy/README (T8), ซ่อน/ลบ/revive (T3), สิทธิ์ (T3,4,7), snapshot ข้อความในสัญญา (T5)
- **Type consistency:** `bandwidthRouteKey`/`findBandwidthRoute` (T1) ใช้ใน T2,3,5; `RouteInput`/`parseRoute` (T3) ใช้ใน T6; `saveRoutePort` (T4) ใช้ใน T7; `RouteRow`/`RouteDetail` (T6,7) ใช้ใน T8
- **Proportion:** แผนยาวประมาณ 1.5 เท่าของ spec — ไม่มี function body ยกเว้นที่ระบุว่าเลียนแบบไฟล์อ้างอิง
