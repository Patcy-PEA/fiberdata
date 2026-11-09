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

## โครงสร้าง

- `src/app/globals.css` — design tokens (CSS variables + Tailwind theme) ตาม DESIGN.md
- `src/lib/tokens.ts` — token เดียวกันสำหรับใช้ใน JS/กราฟ
- `src/components/ui/` — shadcn/ui (style base-nova, Base UI)
- `public/brand/` — โลโก้และภาพพื้นหลัง
- `design/`, `data/`, `docs/` — เอกสาร handoff และข้อมูลอ้างอิงสำหรับ seed
