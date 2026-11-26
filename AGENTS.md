<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Agent notes (บันทึกส่งต่อระหว่าง session — อัปเดตทุกครั้งที่ทำงาน)

**กติกา:** ก่อนเริ่มงานอ่านส่วนนี้และ `docs/PLAN.md`; ก่อนจบทุกครั้ง (และก่อน commit) อัปเดตทั้งสองที่ — สถานะงานใน PLAN.md, ข้อควรรู้/การตัดสินใจใหม่ที่นี่
commit message ภาษาไทย ละเอียดพอให้ session ถัดไปทำต่อได้ (ทำอะไร/ทำไม/ผู้ใช้ตัดสินอะไร/ข้อควรรู้/ที่ยังไม่ทำ), แยก commit ต่อขั้น, commit เมื่อผู้ใช้สั่งเท่านั้น, ไม่แตะไฟล์ที่ session อื่นแก้ค้างอยู่
**Branch:** ทุกครั้งที่แก้ฟีเจอร์ให้แตก branch ใหม่จาก `main` (`feat/<หน้า>-<เรื่อง>`, `fix/…`, `docs/…`) commit/push บน branch แล้วเปิด PR เข้า `main` ห้าม commit ฟีเจอร์ตรงบน `main`; โฟลเดอร์ใช้ร่วมหลาย session ห้าม `git switch` ในโฟลเดอร์หลัก ให้ใช้ `git worktree add ../Fiberdata-<ชื่อ> -b <branch> main` (รายละเอียดใน `docs/PLAN.md`)

### สถานะปัจจุบัน (2026-11-23)
- Dashboard, คู่สัญญา, สัญญา, Fiber optic, สถานที่, Bandwidth: ใช้งานได้ (รายละเอียดและประวัติใน `docs/PLAN.md`)
- `/ducts` ระยะที่ 1 ทำแล้วบน branch `claude/ducts-page-2a1744` (ยังไม่ commit/PR); ยังไม่ได้ตรวจ/ทำ: `/documents`, `/users`
- remote: `backup` = `D:\Fiberdata-remote.git` (ใช้ `git push backup main`); `origin` = https://github.com/Patcy-PEA/fiberdata (Private, บัญชี Patcy-PEA) ใช้ `git push`; gh portable อยู่ที่ `%LOCALAPPDATA%\Programs\gh-cli\bin\gh.exe` (ล็อกอินแล้ว)

### การตัดสินใจของผู้ใช้ที่ต้องคงไว้
- Bandwidth: ค่าบริการคงสูตร Mbps จริง (Mbps ÷ 2 × อัตรา) ไม่ปัดเป็นขั้น; อุปกรณ์ผูกกับสถานที่; ชื่อ port ตามมาตรฐาน กฟภ. เป็นคำแนะนำบนหน้าจอเท่านั้น ไม่บันทึกเป็นข้อมูล; port ผูกสัญญาด้วย contractId + ต้นทาง/ปลายทาง (ไม่ใช่ serviceLineItemId)
- สิทธิ์หน้า สถานที่/Bandwidth: กบท. + กบข./กดส. แก้ไขได้ ผู้บริหารดูอย่างเดียว
- อนุญาต push `data/contracts/*.json` ขึ้น GitHub เฉพาะ repo Private

- ท่อร้อยสาย: ทะเบียนจุดเป็นข้อมูลแยก (ปลายทางว่าง = จุดเดียว, ท่อใหญ่ 1–2, ท่อย่อยละ 3); ระยะ km เก็บที่จุด; เริ่มจากฝั่งสัญญา — รายการ CONDUIT ผูกจุดแล้วสร้างแถวเช่า (`DuctBooking` ไม่มี subductId) ตามจำนวนท่อย่อย; **ท่อย่อยไม่มีเลขให้ระบุ แสดงแค่เช่า/คงเหลือ (ผู้ใช้ตัดสิน)**; ระยะถัดไปจองจากเขต; สิทธิ์ กบท.+กบข./กดส. แก้ได้ ผู้บริหารดูอย่างเดียว

### ข้อควรรู้เชิงปฏิบัติ
- หลัง migrate/generate ต้อง restart dev server :3000; ตรวจใน browser ด้วย prod build `fiberdata-prod` (:3005) ห้ามหยุด :3000
- PostgreSQL portable ค้างได้ (error 487): `Stop-Process` postmaster แล้ว `pg_ctl start -D C:/Users/508219/AppData/Local/Programs/pgsql-data -l C:/Users/508219/AppData/Local/Programs/pgsql-server.log -o "-p 5432 -c listen_addresses=localhost"`
- เทสต์ที่ใช้ dev DB ต้องกรองข้อมูลเฉพาะของตัวเอง (เช่น `payload.contractId`) ไม่นับทั้งตาราง เพราะ dev DB มีแจ้งเตือนจริงปนอยู่ (`audit.int.test.ts` แก้แล้ว)
- บันทึกส่งต่อรายหน้าอยู่ใน shared notes folder: `fiber-page.md`, `sites-page.md`, `bandwidth-page.md`

### บันทึกการทำงาน (ใหม่สุดอยู่บน)
- 2026-11-26: ทะเบียนเส้นทาง Bandwidth Task 2 (branch `feat/bandwidth-routes`) — `backfillBandwidthRoutesTx` (lib/bandwidth/backfill.ts) สร้างเส้นทางหนึ่งเส้นต่อ `bandwidthRouteKey` จากรายการ BANDWIDTH ที่ยังไม่มี `bandwidthRouteId` (ชื่อจากรายการเก่าสุด, เขตจากสัญญา, สถานที่จาก `siteKey`, ใช้เส้นเดิมก่อน/กู้เส้นที่ซ่อน) แล้วย้าย port ด้วย contractId + key (ไม่สนทิศทาง; จับไม่ได้คง `routeId = null` นับใน `unmatchedPorts` = ที่ยังจับไม่ได้ ณ จบรอบ); เขียนทีละแถวผ่าน tx; สคริปต์ `npm run db:backfill-bw-routes` (`-- --dry-run` = rollback) — **ยังไม่ได้รันจริงกับ dev DB** (dry-run: 53 เส้นทาง/93 รายการ/port 0) รอผู้ใช้สั่ง; `db:seed` ล้างข้อมูลแล้วสร้างรายการใหม่โดยไม่มี routeId จึงต้องรัน backfill หลัง seed ทุกครั้ง (README อัปเดตแล้ว) — int test รัน backfill ข้อมูลจริงใน tx ที่ rollback ก่อนเพื่อให้ตัวเลขนับเฉพาะที่ทดสอบสร้าง
- 2026-11-26: ทะเบียนเส้นทาง Bandwidth Task 1 (branch `feat/bandwidth-routes`) — เพิ่ม model `BandwidthRoute` (destination ว่าง = จุดเดียว, ผูก `originSite`/`destinationSite`/`region` ไม่บังคับ, `deletedAt` ซ่อนแทนลบ) + `ServiceLineItem.bandwidthRouteId` + `BandwidthPort.routeId` (nullable ทั้งคู่ ยังไม่มี backfill) และ `bandwidthRouteKey`/`findBandwidthRoute` ใน `lib/bandwidth/route-key.ts` (ใช้ `normNode`/`routeKey` เหมือน `ductRouteKey`) — ข้อควรรู้: migration เขียนมือเฉพาะส่วนเพิ่ม เพราะ dev DB ที่แชร์มีตาราง `Reservation` จากอีก branch ทำให้ `migrate diff` ปนคำสั่ง DROP — อย่า copy diff ดิบมาใช้; `tsc` ใน worktree นี้ฟ้อง `PageProps`/`LayoutProps` เพราะยังไม่มี `.next/types` (ไม่เกี่ยวกับงานนี้)
- 2026-11-23: เพิ่มอุปกรณ์จากหน้าวงจรเลือกสถานที่ได้เฉพาะต้นทาง/ปลายทางของวงจร (`CircuitDetail.ends`, `siteChoices`) — ข้อควรรู้: ใช้ `siteKey` จับคู่ชื่อวงจรกับสถานที่/ชื่ออื่น; ปลายที่ไม่ตรงจะกดไม่ได้ ต้องเพิ่มสถานที่หรือชื่ออื่นในหน้า /sites ก่อน
- 2026-11-23: หน้าวงจร Bandwidth มีการ์ดรายละเอียดสัญญา (`ContractCard`) — ข้อมูลมาจาก `getCircuit` (lib/bandwidth/load-circuits.ts) เป็นของฉบับล่าสุด; ถ้าจะเพิ่มช่อง (เช่น หลักประกัน/มูลค่าสัญญา) ให้เพิ่มใน `lineSelect`
- 2026-11-23: วงจรของคู่สัญญาใช้ Access Switch เป็นค่าเริ่มต้น (ปุ่มเพิ่มอุปกรณ์ในหน้าวงจร + ตัวเลือกอุปกรณ์ตอนเพิ่ม port) — ข้อควรรู้: เป็นแค่ค่าเริ่มต้น เปลี่ยนเป็น Router ได้; port ของ กฟภ./อื่น ๆ (ตั้งจากหน้าอุปกรณ์) ไม่ผูกกับค่านี้; สถานที่ในฟอร์มเลือกให้เองเฉพาะเมื่อต้นทาง/ปลายทางตรงกับสถานที่ในระบบ
- 2026-11-23: หน้าท่อร้อยสาย `/ducts` ระยะที่ 1 (branch `feat/ducts-page-registry`, PR #4) — ทะเบียนจุด/เส้นทาง (ปลายทางไม่บังคับ, ท่อใหญ่ 1–2, ท่อย่อยละ 3), สัญญา CONDUIT ผูกจุด + แถวเช่าท่อย่อย (`DuctBooking` ไม่มี subductId), ไฟล์แนบของจุด (ใช้ `SegmentFiles` ร่วมกับ Fiber ผ่านพร็อพ `actions`); ผู้ใช้ตัดสิน: ท่อย่อยไม่มีเลข แสดงแค่เช่า/คงเหลือ (ไม่มี "รอระบุ"); ข้อควรรู้: `getCurrentUser` คืน KBT เสมอ จึงทดสอบสิทธิ์ EXEC ไม่ได้ในเบราว์เซอร์; migration `20261123120000`, `20261123120100`, `20261123140000` ตามหลัง `20261123090000_bandwidth_devices`
- 2026-11-23: แก้เทสต์ `audit.int.test.ts` ข้อ "ยกเลิกสัญญา → แจ้ง กปร." ที่ fail (นับได้ 2 ไม่ใช่ 1) — ต้นเหตุคือเทสต์ดึง Notification `CONTRACT_CANCELLED` ทั้งตาราง แต่ dev DB มีของจริงค้างอยู่ 1 รายการ จึงกรองด้วย `payload.contractId` ของสัญญาที่ทดสอบ (เหมือนข้อ core ที่กรองด้วย `coreAssignmentId`); ไม่แตะข้อมูลจริง; รันทั้งชุดผ่าน 317/317 และ eslint ผ่าน
- 2026-11-23: แก้ฟอร์มแผงข้าง (แผง "เพิ่มอุปกรณ์ Bandwidth" ฯลฯ) ที่ข้อความซ้อนทับช่องถัดไป — `panelBody` ใน `src/components/fiber/side-panel.tsx` เป็นคอลัมน์ flex ที่เลื่อนได้ ช่องที่มี `min-h-11` ถูกบีบเหลือความสูงขั้นต่ำเมื่อเนื้อหายาว จึงเพิ่ม `*:shrink-0` ที่กล่องกลาง (ใช้ร่วมกับฟอร์มเส้นทาง Fiber/สถานที่/Bandwidth); ตรวจแล้วเฉพาะแผงเพิ่มอุปกรณ์ Bandwidth — ฟอร์มอื่นยังไม่ได้เปิดดู
- 2026-11-23: เพิ่มหน้า `/bandwidth/circuits/[lineId]` (รายละเอียดวงจร: เพิ่ม/แก้ไข/ลบ port ของวงจร) และแถวในตารางกดได้ทั้งแถวเหมือน Fiber (ห้ามใส่ `<a>` ซ้อนในแถว — ลิงก์อุปกรณ์/สัญญาอยู่ในหน้าวงจร) ลิงก์มาที่นี่แทนหน้าจุด — ข้อควรรู้: เขียนผ่าน `saveCircuitPort` ใน `bandwidth/actions.ts` (ผูกสัญญา/วงจร/คู่สัญญาจาก lineId ฝั่ง server); `lineId` = id รายการในฉบับล่าสุดตอนที่ลิงก์ถูกสร้าง ถ้าสัญญาออกฉบับใหม่ลิงก์เก่าจะชี้รายการเก่า (port ยังผูกด้วยคีย์ต้นทาง–ปลายทาง จึงไม่หาย); ยังไม่ได้ทดสอบเขียนข้อมูลในเบราว์เซอร์เพราะ dev DB ยังไม่มีอุปกรณ์
- 2026-11-23: หน้า `/bandwidth` ยุบเป็นตารางเดียว (`CircuitList`: 1 แถว = 1 วงจรตามสัญญา) ตามที่ผู้ใช้สั่ง — ข้อควรรู้: ชื่อวงจรลิงก์ไป `/bandwidth/[siteId]` ผ่าน `CircuitRow.pointId` (`siteKeyMap`/`pointIdFor` ใน `lib/bandwidth/circuits.ts`, ใช้ร่วมกับ `loadLinePoints` ของหน้าสัญญา); `listPoints`/`PointList`/ตัวกรองชนิดอุปกรณ์ถูกลบ; `getPoint` ยังใช้กับหน้ารายละเอียดจุด; `deviceSummary` ย้ายไป `lib/bandwidth/standard.ts`
- 2026-11-23: คอลัมน์สัญญาในตารางจุด Bandwidth และการ์ดสัญญาในหน้าจุด ปรับให้เหมือน Fiber optic (`PointContract.revisionNo` จาก `load-points.ts`) — ข้อควรรู้: แบบอย่างอยู่ที่ `components/fiber/segment-list.tsx` และ `app/(app)/fiber/[id]/page.tsx` (`Contracts`) ถ้าแก้ที่นั่นให้แก้ฝั่ง Bandwidth ตามด้วย
- 2026-11-23: เส้นทาง Bandwidth ในหน้าสัญญาลิงก์ไปหน้าจุด `/bandwidth/[siteId]` (`loadLinePoints`: จับคู่ต้นทาง ถ้าไม่ตรงใช้ปลายทาง ด้วย `siteKey`) — ข้อควรรู้: ปลายทางที่ไม่ตรงกับสถานที่ใดในระบบ (เช่น บ.1/2567 "สถานีไฟฟ้าอรัญประเทศ 1", บ.7/2561 "(ยังไม่ได้นำเข้า)") ยังลิงก์ไป `/bandwidth?contract=…` เหมือนเดิม; ถ้าต้องการให้ลิงก์ได้ ให้สร้างสถานที่/เพิ่มชื่ออื่นในหน้าสถานที่
- 2026-11-23: หน้า `/bandwidth` เปลี่ยนเป็นรายการ "จุด" (สถานที่) + `/bandwidth/[siteId]` รายละเอียดจุด; หน้าอุปกรณ์ย้ายเป็น `/bandwidth/devices/[id]` (ลิงก์ในหน้าสัญญา/สถานที่/วงจรอัปเดตแล้ว) — ข้อควรรู้: จุดที่ปลายทางวงจรไม่ตรงกับสถานที่ใด (เช่น "สนญ. (DC)") ไม่เป็นจุด แต่ยังเห็นในการ์ด "วงจรตามสัญญา" ท้ายหน้า; ปลายทางที่เป็นสถานที่อยู่ในระบบแต่ชื่อสะกดต่างกันให้ใช้ "ชื่ออื่น" ของสถานที่; `listPoints` โหลดทุกจุดแล้วกรองในหน่วยความจำ (สถานที่ ~30 แห่ง) — ถ้าสถานที่เพิ่มมากให้ย้ายไปกรองใน query
- 2026-11-23: หน้า Bandwidth เพิ่มรายการ "วงจรตามสัญญา" (`lib/bandwidth/load-circuits.ts`, `components/bandwidth/circuit-list.tsx`) และแก้ฟอร์มเพิ่มอุปกรณ์ที่ข้อความซ้อนกัน — ข้อควรรู้: ลูกของคอนเทนเนอร์ flex-col ที่ `overflow-y-auto` ต้องใส่ `shrink-0` ไม่งั้นถูกบีบ; ตรวจ branch ใน worktree ได้ด้วย `npm run build` + junction `node_modules` + `turbopack.root: "D:/"` ชั่วคราว (ห้าม commit) — build แบบ webpack ไม่มี Tailwind ใน repo นี้
- 2026-11-23: แก้ seed ให้ลบข้อมูล Bandwidth ได้ (ก่อนหน้านี้ `db:seed` พังเมื่อมีอุปกรณ์/port) + เขียนขั้นตอนตั้งเครื่องใหม่ใน README; ผู้ใช้ไม่ต้องการข้อมูลตัวอย่างเพิ่ม; ทดสอบบน DB ชั่วคราว ไม่แตะ dev DB — ข้อควรรู้: `db:seed` ล้างทุกตารางยกเว้น AuditLog ห้ามรันบน DB ที่มีข้อมูลจริงที่กรอกแล้ว
- 2026-11-23: สร้าง repo Private `fiberdata` บน GitHub และ push main (รวม `data/contracts/*.json` ตามที่ผู้ใช้อนุญาต); ต่อไป push ทั้ง `origin` และ `backup`
- 2026-11-23: เพิ่มการ์ดอุปกรณ์ Bandwidth ในหน้าสถานที่, ตั้ง remote `backup`, สร้าง `docs/PLAN.md` และส่วนนี้
- 2026-11-23: หน้า Bandwidth เสร็จ (commit 255721b, 15e1832, c658ef6)
- 2026-11-23: หน้ารายละเอียดเส้นทาง Fiber `/fiber/[id]` — ต้นทาง/ปลายทางที่ชื่อตรงกับสถานที่ในระบบ (รวมชื่ออื่น) เป็นลิงก์ไป `/sites/[id]` ผ่าน `siteIdsByName` ใน `src/lib/sites/load.ts` (จับคู่ด้วย `siteKey` ชื่อที่ไม่มีสถานที่ยังแสดงเป็นข้อความเฉย ๆ); งานนี้ session หน้าสถานที่ทำค้างไว้แล้วถูกเก็บเข้า commit ตามคำสั่งผู้ใช้ "commit working tree" — tsc ผ่าน แต่ยังไม่ได้ตรวจลิงก์ในเบราว์เซอร์และไม่มีเทสต์ของ `siteIdsByName`
