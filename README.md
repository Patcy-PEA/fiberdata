# Fiber Data

ระบบบริหารสัญญาเช่าเส้นใยแก้วนำแสง กฟภ. — ดูขอบเขตและกฎใน [CLAUDE.md](CLAUDE.md), [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md), [docs/DESIGN.md](docs/DESIGN.md)

## เริ่มใช้งาน (dev)

> ตั้งเครื่องใหม่ (Mac/Linux/Windows + Docker) และแผนส่งมอบ/นำขึ้นระบบจริง: ดู [docs/ROLLOUT.md](docs/ROLLOUT.md) — ขั้นตอนด้านล่างเป็นแบบ Windows + PostgreSQL ติดตั้งเอง

```bash
powershell -File scripts/db-start.ps1   # เปิด PostgreSQL ในเครื่อง (localhost:5432)
npm install                              # รัน prisma generate ให้อัตโนมัติ
npm run db:migrate                       # สร้าง/อัปเดตตาราง
npm run db:seed                          # เขต/จังหวัด, อัตรา, สัญญาจริง 6 ฉบับจาก data/contracts (รันซ้ำได้)
npm run db:backfill-bw-routes            # สร้างทะเบียนเส้นทาง Bandwidth จากรายการในสัญญา (รันหลัง seed ทุกครั้ง; รันซ้ำได้)
npm run dev                              # http://localhost:3000
```

`npm run db:reset` ล้างฐานข้อมูลทั้งหมดแล้ว migrate + seed ใหม่ (รวม AuditLog)

### ตั้งระบบบนเครื่องใหม่ (ข้อมูลตั้งต้น)

1. ติดตั้ง Node.js และ PostgreSQL แล้วสร้างฐานข้อมูลชื่อ `fiberdata`
2. `git clone https://github.com/Patcy-PEA/fiberdata.git` (repo Private — ต้องล็อกอิน GitHub ด้วยบัญชีที่มีสิทธิ์)
3. สร้าง `.env` จาก `.env.example` (ไม่อยู่ใน git) แล้ว `npm install`
4. `npx prisma migrate deploy` สร้างตารางทั้งหมดจาก `prisma/migrations` — ถ้าฐานข้อมูลมีข้อมูลอยู่แล้ว (ไม่ seed ใหม่) ให้รัน `npm run db:backfill-bw-routes` ต่อทันที (ดูข้อ 5)
5. `npm run db:seed` — **ล้างข้อมูลทุกตารางยกเว้น AuditLog แล้วนำเข้าใหม่**: 12 เขต + จังหวัด/อำเภอพิเศษ (`data/regions.json`), อัตราค่าบริการ (`data/rates.json`), สัญญาจริง 6 ฉบับ (`data/contracts/*.json`) พร้อมคู่สัญญา เส้นทาง core และสถานที่ที่ผูกจากรายการบริการ SITE
   - seed ยังไม่สร้างทะเบียนเส้นทาง Bandwidth — รัน `npm run db:backfill-bw-routes` หลัง seed ทุกครั้ง (และหลัง migrate กับฐานข้อมูลเดิม): สร้างเส้นทางจากรายการ BANDWIDTH เดิมและผูก port เข้ากับเส้นทาง; รันซ้ำได้ ไม่เปลี่ยนผลเพิ่ม; `npm run db:backfill-bw-routes -- --dry-run` ดูตัวเลขโดยไม่เขียนข้อมูล
6. `npm run dev`

ข้อควรรู้: seed ไม่สร้างข้อมูลที่ผู้ใช้กรอกในระบบ (อุปกรณ์/port Bandwidth, ทรัพย์สินในสถานที่, ไฟล์แนบ) — ถ้าต้องย้ายข้อมูลที่กรอกแล้วไปเครื่องอื่น ให้ใช้ `pg_dump`/`pg_restore` ของฐานข้อมูล และคัดลอกโฟลเดอร์ `storage/` (ไฟล์แนบ) ไปด้วย

คัดลอก `.env.example` เป็น `.env` แล้วใส่รหัสผ่านฐานข้อมูล

## คำสั่งตรวจ

```bash
npm run lint
npm run typecheck
npm run build
```

## การแก้ไขข้อมูล (Audit log)

ทุกการเขียนข้อมูล (ยกเว้น `AuditLog`/`Notification`) ต้องอยู่ใน `auditedTransaction` — ถ้าเขียนตรงผ่าน `db` จะ throw `AuditRequiredError`

```ts
import { auditedTransaction } from "@/lib/audit";

await auditedTransaction({ actor: user.id, role: user.role, reason: "ลูกค้าขอยกเลิก" }, async (tx) => {
  await tx.contract.update({ where: { id }, data: { status: "CANCELLED" } }); // ใช้ tx เสมอ
});
```

ระบบบันทึก AuditLog (1 แถวต่อฟิลด์ที่เปลี่ยน) และสร้างแจ้งเตือนตามกฎ REQUIREMENTS §9 ใน transaction เดียวกัน (`src/lib/audit`, `src/lib/notifications/rules.ts`)
`prisma/seed.ts` ใช้ client แยกที่ไม่ผ่าน audit (ข้อมูลตั้งต้นเท่านั้น)

## แจ้งเตือนตามรอบเวลา

```bash
npm run notify:run   # สัญญาใกล้ครบกำหนด 90/60 วัน, ถึงรอบ OTDR, ส่งอีเมลที่ค้าง — ตั้ง Task Scheduler ให้รันวันละครั้ง
```

อีเมลผู้รับต่อหน่วยงาน: `NOTIFY_EMAIL_KBT`, `NOTIFY_EMAIL_KBK`, `NOTIFY_EMAIL_KDS`, `NOTIFY_EMAIL_FINANCE`, `NOTIFY_EMAIL_KPR` (ยังไม่ได้ต่อ SMTP)

## โครงสร้าง

- `src/app/globals.css` — design tokens (CSS variables + Tailwind theme) ตาม DESIGN.md
- `src/lib/tokens.ts` — token เดียวกันสำหรับใช้ใน JS/กราฟ
- `src/components/ui/` — shadcn/ui (style base-nova, Base UI)
- `public/brand/` — โลโก้และภาพพื้นหลัง
- `design/`, `data/`, `docs/` — เอกสาร handoff และข้อมูลอ้างอิงสำหรับ seed
