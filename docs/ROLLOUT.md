# แผนส่งมอบงานให้นักพัฒนาคนถัดไป (MacBook + Docker)

เอกสารนี้ใช้ตั้งเครื่องใหม่ให้ทำงานต่อได้ และเป็นโครงแผนนำขึ้นระบบจริง อ่านคู่กับ [CLAUDE.md](../CLAUDE.md), [docs/PLAN.md](PLAN.md) และ "Agent notes" ใน [AGENTS.md](../AGENTS.md)
สถานะ ณ 2026-12-14: `main` = หลัง PR #71 · migration ล่าสุด `20261209110000_multi_region_province` · ฐาน dev มี 153 บริษัท / 182 สัญญา (snapshot ล่าสุด 2026-12-14 รวมผนวกสัญญา PDF ทุกปี: 329 ฉบับ / 828 สถานที่)

> ส่วนที่ติดป้าย **[ยังไม่ทดสอบ]** เขียนไว้แต่ยังไม่เคยรันจริง (เครื่องที่ทำเอกสารไม่มี Docker) — รันครั้งแรกบน Mac แล้วแก้เอกสาร/สคริปต์ตามที่พบ

## 1. สิ่งที่ต้องมีบน MacBook

| รายการ | หมายเหตุ |
|---|---|
| Homebrew | `/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"` |
| Docker Desktop (หรือ OrbStack/Colima) | image `postgres:18` มีรุ่น arm64 ใช้บน Apple Silicon ได้ตรง ๆ |
| Node.js ≥ 22 LTS | `brew install fnm` แล้ว `fnm install 22` (Next.js 16 ต้อง ≥ 20.9; repo ยังไม่ระบุ `engines`) |
| git + gh | `brew install git gh` แล้ว `gh auth login` ด้วยบัญชีที่มีสิทธิ์ repo `Patcy-PEA/fiberdata` |
| (ทางเลือก) `libpq` | `brew install libpq` ให้มี `pg_dump` ในเครื่อง — ถ้าไม่มี `npm run db:export` จะใช้ Docker แทน |

## 2. ตั้งเครื่องครั้งแรก

```bash
git clone https://github.com/Patcy-PEA/fiberdata.git && cd fiberdata
cp .env.example .env
```

แก้ `DATABASE_URL` ใน `.env` ให้ตรงกับ `docker-compose.yml`:

```
DATABASE_URL="postgresql://fiberdata:fiberdata@localhost:5432/fiberdata?schema=public"
```

```bash
docker compose up -d --wait db     # PostgreSQL 18 ที่ localhost:5432 (ข้อมูลอยู่ใน volume fiberdata-pg)
npm install                        # รัน prisma generate ให้เอง
```

จากนั้นเลือกที่มาของข้อมูล **อย่างใดอย่างหนึ่ง**

### ทาง A — ข้อมูลตั้งต้น (ไม่มีข้อมูลลูกค้าจริง)

```bash
npx prisma migrate deploy
npm run db:seed                    # ⚠ ล้างทุกตารางยกเว้น AuditLog แล้วนำเข้า 12 เขต/จังหวัด อัตรา และสัญญา 6 ฉบับตัวอย่าง
npm run db:backfill-bw-routes      # ต้องรันหลัง seed ทุกครั้ง
```

### ทาง B — กู้คืน snapshot ของฐาน dev (ข้อมูลจริง: 153 บริษัท / 182 สัญญา)

ไฟล์ snapshot อยู่ที่ branch `db-snapshots` ของ remote `backup` (`D:/Fiberdata-remote.git` บนเครื่อง Windows เดิม) **ไม่อยู่บน GitHub** เพราะมีชื่อบริษัท เลขผู้เสียภาษี ผู้ติดต่อ
ให้ผู้ดูแลส่งไฟล์ `fiberdata-<วันที่>-<migration>.sql` และโฟลเดอร์ `storage/files/` (ไฟล์แนบ — **dump ไม่รวมไฟล์แนบ**) มาทางช่องทางที่เข้ารหัส/ภายในองค์กร ห้ามส่งผ่าน GitHub, อีเมลสาธารณะ หรือแชตที่ไม่ใช่ขององค์กร

```bash
mkdir -p backups && cp /path/to/fiberdata-*.sql backups/
docker compose down -v && docker compose up -d --wait db      # ฐานว่าง
docker compose exec -T db psql -U fiberdata -d fiberdata -v ON_ERROR_STOP=1 < backups/fiberdata-<วันที่>-<migration>.sql   # [ยังไม่ทดสอบบน Mac]
npx prisma migrate deploy          # ควรไม่ทำอะไร (ตาราง _prisma_migrations อยู่ใน dump)
mkdir -p storage && cp -R /path/to/files storage/files          # ไฟล์แนบ (หรือชี้ FILE_STORAGE_DIR ใน .env)
```

ตรวจว่ากู้ได้ครบ (ควรได้ 153 / 182):

```bash
docker compose exec db psql -U fiberdata -d fiberdata -tAc 'select (select count(*) from "Customer"), (select count(*) from "Contract")'
```

ตรวจไฟล์ dump โดยไม่แตะ dev DB: `npm run db:restore-check` [ยังไม่ทดสอบ]

### ตรวจว่าเครื่องพร้อม

```bash
npm run typecheck && npm run lint
npm run test:docker                # เทสต์ทั้งชุดบน PostgreSQL ชั่วคราว (port 5433) ไม่แตะ dev DB   [ยังไม่ทดสอบ]
npm run dev                        # http://localhost:3000 — เปิด /customers /contracts /fiber /bandwidth /sites /ducts
```

## 3. วิธีทำงานประจำวัน (กฎจาก CLAUDE.md)

1. แตก branch จาก `main` ทุกครั้ง `feat/<หน้า>-<เรื่อง>` แล้วเปิด PR — ห้าม commit ฟีเจอร์ตรงบน `main`; ถ้าหลาย session ใช้โฟลเดอร์เดียวกัน ใช้ `git worktree add ../fiberdata-<ชื่อ> -b <branch> origin/main`
2. ก่อน commit: อัปเดตสถานะใน `docs/PLAN.md` + เขียน "Agent notes" ใน `AGENTS.md`; commit message ละเอียดพอให้คนถัดไปทำต่อได้
3. **หลัง pull ที่มี migration ใหม่:** `npx prisma migrate deploy && npx prisma generate` แล้ว restart `npm run dev` (ไม่งั้นหน้าที่ใช้ตารางใหม่พัง)
4. **เมื่อแก้ schema หรือนำเข้าข้อมูล:** `npm run db:export` แล้วเก็บ snapshot ตามกฎ (ห้าม commit dump ลง branch ที่ push GitHub — ดู CLAUDE.md)
5. เทสต์ใช้ `npm run test:docker` แทนการรันบน dev DB (เทสต์เคยปะปนกับข้อมูลจริงใน dev DB)
6. ค่าเงินเป็น `Decimal` หน่วยบาทไม่รวม VAT · ทุกการแก้ไขข้อมูลต้องผ่าน `auditedTransaction` · ฟังก์ชันคำนวณค่าบริการต้องมี unit test

## 4. แผนนำขึ้นระบบจริง (prod) — โครง ยังมีข้อที่ต้องตัดสินใจ

ยังไม่มีการตัดสินใจเรื่องที่ติดตั้ง (host), ระบบล็อกอิน/สิทธิ์ผู้ใช้จริง (role `KBT`/`TECH`/`EXEC` ตาม REQUIREMENTS) และที่เก็บไฟล์แนบ (S3-compatible) — ต้องปิดข้อเหล่านี้ก่อนเริ่มขั้น 2

| ขั้น | งาน | ผ่านเมื่อ |
|---|---|---|
| 0 เตรียม | ตัดสินใจ host/ฐานข้อมูล prod · ตั้ง secret (DATABASE_URL, FILE_STORAGE) นอก git · ตรวจ visibility ของ repo (ดูข้อ 5) | มีเอกสารตัดสินใจและผู้รับผิดชอบ |
| 1 staging | สร้าง PostgreSQL 18 แยก (Docker ได้) → กู้ snapshot (ทาง B) → `migrate deploy` → `npm run build && npm start` | สมุดตรวจหน้าหลักทุกหน้าผ่าน, `test:docker` ผ่าน |
| 2 ซ้อมบน copy ของ prod | ถ้า prod มีข้อมูลอยู่แล้ว: `npm run db:export` (ชี้ DATABASE_URL ไป prod แบบอ่านอย่างเดียว) → กู้ลง staging → `migrate deploy` | migration จบไม่มี error, จำนวนแถวก่อน/หลังตรงกัน |
| 3 ก่อนขึ้นจริง | export prod ไว้เป็นจุดย้อนกลับ · ประกาศช่วงปิดปรับปรุง | ไฟล์ export ตรวจกู้คืนได้ (`db:restore-check`) |
| 4 ขึ้นจริง | `prisma migrate deploy` → deploy แอป → smoke test: login, /customers, /contracts, เปิดไฟล์แนบ, สร้าง/แก้สัญญาทดสอบแล้วดู audit log | smoke test ผ่านทุกข้อ |
| 5 ย้อนกลับ | ถ้าพัง: หยุดแอป → ดรอป/สร้างฐานใหม่ → กู้ export จากขั้น 3 → deploy เวอร์ชันเดิม | กลับสู่ข้อมูลก่อนขึ้นจริง |

กฎ: ห้ามรัน `npm run db:seed` / `db:reset` กับ prod (ล้างข้อมูล) · migration ที่ลบคอลัมน์ต้องคัดลอกข้อมูลก่อนเสมอ (ตัวอย่าง `20261209110000_multi_region_province`)

## 5. ความเสี่ยง/ของค้างที่ผู้รับช่วงต้องรู้

- **Repo visibility:** `README.md` บอกว่า repo เป็น Private แต่ตรวจเมื่อ 2026-12-09 พบว่า `Patcy-PEA/fiberdata` เป็น **PUBLIC** — ยืนยันเจตนาและแก้ให้ตรงกัน ก่อนมีข้อมูลจริงเพิ่มใน repo (ตอนนี้ไม่มีข้อมูลลูกค้าจริงใน git; สัญญาจริง 6 ฉบับใน `data/contracts/*.json` ควรตรวจว่าเปิดเผยได้)
- **สคริปต์ Docker ยังไม่ทดสอบ:** `docker-compose.yml`, `scripts/test-docker.mjs`, `scripts/db-restore-check.mjs`, ทางสำรอง docker ใน `scripts/db-export.mjs` — `prisma db seed` อาจยังไม่พอสำหรับเทสต์บางข้อ
- **ข้อมูลที่นำเข้าจาก Excel ยังไม่ครบ:** สร้างแค่หัวสัญญา (เลขที่/บริษัท/วันที่/เขต/จังหวัด/กลุ่ม) ไม่มีฉบับ รายการบริการ หรือ core; ข้ามกรุงเทพมหานครและ "สนญ. (Z)"; ข้ามแถวเลขสัญญา "-" (อมตะ บี.กริม ระยอง 1/2/4) — รายละเอียดกฎใน memory `project-excel-contract-import` และ PR #70
- **12 สัญญาที่มีในระบบก่อนนำเข้า** ต่างจาก Excel (วันเริ่ม/สิ้นสุด/เขต/กลุ่ม) — รอผู้ใช้ตัดสินรายสัญญา
- **เลขสัญญามีส่วนต่อท้าย** เช่น `บ.14/2559 (ย)` ผ่านฟอร์มสัญญาไม่ได้ (`CONTRACT_NO_RE`) — แก้ก่อนให้ผู้ใช้แก้สัญญาเหล่านี้
- **`scripts/db-start.ps1` ใช้ได้เฉพาะ Windows** (PostgreSQL แบบ portable) — บน Mac/Linux ใช้ `docker compose` แทน
- README ส่วน "เริ่มใช้งาน" ยังเขียนสำหรับ Windows — ใช้ข้อ 2 ของเอกสารนี้แทนจนกว่าจะรวมกัน
- มี `Group Invoice*` ที่ไม่ใช่โค้ดโปรเจกต์วางปะปนในบางเครื่อง ห้าม commit

## 6. เช็กลิสต์ส่งมอบ

- [ ] ผู้รับมีสิทธิ์ repo และ `gh auth login` แล้ว
- [ ] ได้ไฟล์ snapshot `.sql` + `storage/files/` ทางช่องทางปลอดภัย (ถ้าเลือกทาง B)
- [ ] `docker compose up -d --wait db` + `npm run dev` เปิดหน้า `/customers` ได้ และได้ 153 / 182 (ทาง B)
- [ ] `npm run test:docker` ผ่าน — ถ้าไม่ผ่านให้แก้สคริปต์แล้วลบป้าย [ยังไม่ทดสอบ] ในเอกสารนี้
- [ ] อ่าน CLAUDE.md, REQUIREMENTS.md, AGENTS.md "Agent notes" และ PLAN.md แล้ว
- [ ] ตัดสินใจข้อ 4 ขั้น 0 (host, auth, ที่เก็บไฟล์) และข้อ 5 (visibility ของ repo)
