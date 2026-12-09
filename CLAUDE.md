# Fiber Data — คู่มือโปรเจกต์สำหรับ Claude Code

ระบบเว็บภายในของ กฟภ. (การไฟฟ้าส่วนภูมิภาค) สำหรับบริหารสัญญาเช่า Dark Fiber, Submarine, Bandwidth,
พื้นที่ติดตั้งอุปกรณ์ในสถานีไฟฟ้า และท่อร้อยสาย พร้อมติดตามการใช้งานระดับ core

อ่านก่อนเริ่มงานทุกครั้ง:
- `docs/REQUIREMENTS.md` — ขอบเขต ข้อมูล กฎธุรกิจ สิทธิ์ผู้ใช้ (แหล่งความจริงหลัก)
- `docs/DESIGN.md` — design tokens, layout, พฤติกรรมของหน้า Dashboard
- `design/dashboard-prototype.dc.html` — ต้นแบบหน้า Dashboard ที่กดเล่นได้ (อ้างอิงหน้าตาและ interaction;
  เป็นไฟล์รูปแบบ Design canvas ไม่ใช่โค้ด production — ห้าม import ตรง ให้ถอดแบบมาเป็น component)
- `data/regions.json`, `data/rates.json` — ข้อมูลอ้างอิงสำหรับ seed

## Stack ที่แนะนำ (ปรับได้ถ้าทีมมีมาตรฐานอื่น — ถามก่อนเปลี่ยน)
- Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui
- PostgreSQL + Prisma
- Auth: แยก role `KBT` (กบท.), `TECH` (กบข./กดส.), `EXEC` (ผู้บริหาร)
- ไฟล์แนบเก็บใน object storage (S3-compatible) อ้างอิงด้วย key

## กฎการทำงาน
- UI ภาษาไทยเป็นหลัก คำเฉพาะทางเป็นอังกฤษได้ (Dark Fiber, core, Bandwidth, e-LG)
- ฟอนต์ Anuphan, สีตาม `docs/DESIGN.md` — อย่าใช้สีนอก token
- เงินเก็บเป็น `Decimal` (ห้าม float) หน่วยบาท ไม่รวม VAT
- ทุกการแก้ไขข้อมูลต้องเขียน audit log (append-only) ใน transaction เดียวกัน
- ไม่เขียนทับข้อมูลสัญญา: การเปลี่ยนแปลงสัญญา (มีเอกสารจริง) เป็น Revision ใหม่เสมอ — ข้อยกเว้นเดียว:
  "แก้ไข" ข้อมูลที่กรอกผิดของฉบับล่าสุดในฉบับเดิม (ต้องมีเหตุผล, audit log ทุกช่อง) และ "ลบ" ฉบับเปลี่ยนแปลงล่าสุดที่บันทึกผิด
  ดู REQUIREMENTS §5
- ฟังก์ชันคำนวณค่าบริการ (ADSS ขั้นต่ำ/เพดาน, prorate, ดอกเบี้ย, cost share) ต้องมี unit test
- ใช้ข้อมูลตัวอย่างที่ชัดว่าเป็นตัวอย่าง ห้ามแต่งข้อมูลลูกค้าจริงเพิ่ม
- งานใหญ่ให้ทำเป็นขั้นตามลำดับใน `PROMPT.md` และ commit แยกแต่ละขั้น
- ทุกครั้งที่ทำงานต้องอัปเดตสถานะใน `docs/PLAN.md` และบันทึกใน `AGENTS.md` ส่วน "Agent notes" ก่อน commit; commit message ละเอียดพอให้ session ถัดไปทำต่อได้
- ทุกครั้งที่แก้ฟีเจอร์ให้แตก branch ใหม่จาก `main` (`feat/<หน้า>-<เรื่อง>`) แล้วเปิด PR — ห้าม commit ฟีเจอร์ตรงบน `main`; ใช้ `git worktree` แทนการ `git switch` เมื่อมี session อื่นใช้โฟลเดอร์เดียวกัน (ดู `docs/PLAN.md`)
- ทุกครั้งที่แก้ schema (migration ใหม่) หรือนำเข้าข้อมูลใหม่ลงฐานข้อมูล ต้องถามผู้ใช้ว่าจะ export ฐานข้อมูลไว้ใช้นำเข้า dev/prod ครั้งถัดไปไหม — ใช้ `npm run db:export` (ได้ไฟล์ใน `backups/`; ใช้ได้ทั้ง Windows/Linux/macOS) แล้วตรวจกู้คืนด้วย `npm run db:restore-check` (ต้องมี Docker); ไฟล์ dump มีข้อมูลลูกค้าจริง และ repo GitHub เป็น public → ห้าม commit ไฟล์ dump ลง branch ที่ push ขึ้น GitHub (`/backups/` อยู่ใน .gitignore); เก็บ snapshot ใน git ได้เฉพาะ branch `db-snapshots` ที่ push ไป remote `backup` เท่านั้น
