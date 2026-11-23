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
- `audit.int.test.ts` ข้อ "ยกเลิกสัญญา" fail เมื่อ dev DB มี Notification CONTRACT_CANCELLED จริง (ไม่ใช่บั๊กของโค้ด)
- บันทึกส่งต่อรายหน้าอยู่ใน shared notes folder: `fiber-page.md`, `sites-page.md`, `bandwidth-page.md`

### บันทึกการทำงาน (ใหม่สุดอยู่บน)
- 2026-11-23: หน้าท่อร้อยสายระยะที่ 1 (branch `claude/ducts-page-2a1744`, ยังไม่ commit) — schema 2 migration (deploy กับ dev DB ที่ใช้ร่วมแล้ว), `src/lib/ducts/*`, `src/components/ducts/*`, `src/app/(app)/ducts/*`, แก้ `lib/contracts` (validate/save/cancel/load*/view/draft) + ฟอร์มสัญญา; ตัดสินใจเอง: สร้างจุดใหม่จากสัญญาอัตโนมัติ (1 ท่อใหญ่), จำนวนท่อย่อยเกินที่จุดมี = error, เก็บรายการต้องวางแผนผ่าน `syncDuctsTx` (อ่านจาก DB) แทนส่ง needs ผ่านทุกจุดเรียก; ข้อควรรู้: `getCurrentUser` ยังคืน KBT เสมอ จึงทดสอบ UI สิทธิ์ EXEC ในเบราว์เซอร์ไม่ได้ (ตรวจที่ action/หน้าในโค้ด); ค้างตรวจภาพจริง/มือถือเพราะแผง Browser ซ่อน
- 2026-11-23: แก้ seed ให้ลบข้อมูล Bandwidth ได้ (ก่อนหน้านี้ `db:seed` พังเมื่อมีอุปกรณ์/port) + เขียนขั้นตอนตั้งเครื่องใหม่ใน README; ผู้ใช้ไม่ต้องการข้อมูลตัวอย่างเพิ่ม; ทดสอบบน DB ชั่วคราว ไม่แตะ dev DB — ข้อควรรู้: `db:seed` ล้างทุกตารางยกเว้น AuditLog ห้ามรันบน DB ที่มีข้อมูลจริงที่กรอกแล้ว
- 2026-11-23: สร้าง repo Private `fiberdata` บน GitHub และ push main (รวม `data/contracts/*.json` ตามที่ผู้ใช้อนุญาต); ต่อไป push ทั้ง `origin` และ `backup`
- 2026-11-23: เพิ่มการ์ดอุปกรณ์ Bandwidth ในหน้าสถานที่, ตั้ง remote `backup`, สร้าง `docs/PLAN.md` และส่วนนี้
- 2026-11-23: หน้า Bandwidth เสร็จ (commit 255721b, 15e1832, c658ef6)
