# Fiber Data

ระบบบริหารสัญญาเช่าเส้นใยแก้วนำแสง กฟภ. — ดูขอบเขตและกฎใน [CLAUDE.md](CLAUDE.md), [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md), [docs/DESIGN.md](docs/DESIGN.md)

## เริ่มใช้งาน (dev)

```bash
powershell -File scripts/db-start.ps1   # เปิด PostgreSQL ในเครื่อง (localhost:5432)
npm install                              # รัน prisma generate ให้อัตโนมัติ
npm run db:migrate                       # สร้าง/อัปเดตตาราง
npm run db:seed                          # เขต, อัตรา, สัญญาตัวอย่าง 3 ฉบับ (รันซ้ำได้)
npm run dev                              # http://localhost:3000
```

`npm run db:reset` ล้างฐานข้อมูลทั้งหมดแล้ว migrate + seed ใหม่ (รวม AuditLog)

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
