# Prompt เริ่มต้นสำหรับวางใน Claude Code

วางข้อความด้านล่างใน Claude Code หลังเปิดโฟลเดอร์นี้:

---
อ่าน CLAUDE.md, docs/REQUIREMENTS.md และ docs/DESIGN.md ให้ครบก่อน แล้วสร้างโปรเจกต์ Fiber Data ตามลำดับนี้
โดยหยุดสรุปและให้ฉันตรวจหลังจบแต่ละขั้น:

1. Scaffold: Next.js + TypeScript + Tailwind + shadcn/ui ตั้งค่า font Anuphan และ design tokens จาก DESIGN.md
2. Prisma schema ตาม Data Model ใน REQUIREMENTS.md (Customer, CustomerContact, Contract, ContractRevision,
   RevisionPhase, ServiceLineItem, FiberSegment, CoreAssignment, RouteCostShare, ConduitRoute, MainDuct,
   SubDuct, DuctBooking, SiteEquipment, Region, Province, RateTable, AuditLog, Notification, Document)
   พร้อม seed จาก data/regions.json, data/rates.json และสัญญาตัวอย่าง 3 ฉบับใน REQUIREMENTS.md
3. โมดูลคำนวณค่าบริการ (lib/billing) + unit tests: ADSS ขั้นต่ำ/เพดาน, prorate รายวัน, ดอกเบี้ยค้างชำระ,
   การแบ่งค่าบริการเส้นทางร่วม, ตารางค่าบริการรายเดือนของสัญญาที่มีหลายระยะ
4. App shell: sidebar + header ตามต้นแบบ design/dashboard-prototype.dc.html
5. หน้า Dashboard ให้ทำงานเหมือนต้นแบบ (ตัวกรองเดือน/ปี/เขต, การ์ด KPI กดเปิดแผงรายละเอียด,
   รายได้ตามบริการ, การใช้ core, ประวัติล่าสุด, แจ้งเตือน) โดยดึงข้อมูลจากฐานข้อมูลจริง
6. Audit log middleware + ระบบแจ้งเตือนตามกฎใน REQUIREMENTS.md
จากนั้นค่อยทำหน้าอื่นตามที่ฉันสั่งทีละหน้า
---
