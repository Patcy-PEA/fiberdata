# แผนงานและสถานะ (plan with files)

อัปเดตทุกครั้งที่สถานะเปลี่ยน — สถานะ: `todo` · `doing` · `done` · `blocked`
กติกา commit: ข้อความภาษาไทย ละเอียดพอให้ session ถัดไปทำต่อได้ (ทำอะไร/ทำไม/ผู้ใช้ตัดสินอะไร/ข้อควรรู้/ที่ยังไม่ทำ), แยก commit ต่อขั้น, commit เมื่อผู้ใช้สั่งเท่านั้น
กติกา branch: **ทุกครั้งที่แก้ฟีเจอร์ ให้แตก branch ใหม่เสมอ** ชื่อ `feat/<หน้า>-<เรื่อง>` (แก้บั๊ก `fix/…`, เอกสาร `docs/…`) แยกจาก `main` ล่าสุด, commit บน branch นั้น, push `git push -u origin <branch>` + `backup`, แล้วเปิด PR เข้า `main` — ห้าม commit ฟีเจอร์ตรงบน `main`
ข้อควรระวัง: โฟลเดอร์ `D:\Fiberdata` ใช้ร่วมกันหลาย session — การ `git switch` เปลี่ยน branch ของทุก session และพา working tree ที่แก้ค้างไปด้วย จึงให้สร้าง branch ผ่าน worktree แยก (`git worktree add ../Fiberdata-<ชื่อ> -b <branch> main`) หรือทำเมื่อไม่มี session อื่นแก้ค้างอยู่เท่านั้น
บันทึกส่งต่อระหว่าง session อยู่ที่ `AGENTS.md` ส่วน "Agent notes" — อัปเดตคู่กับไฟล์นี้ทุกครั้ง
อ่านก่อนเริ่ม: `CLAUDE.md`, `docs/REQUIREMENTS.md`, `docs/DESIGN.md`; บันทึกส่งต่อของแต่ละหน้าอยู่ใน shared notes folder (`fiber-page.md`, `sites-page.md`, `bandwidth-page.md`)

อัปเดตล่าสุด: 2026-11-27 (รวม main/ทะเบียนเส้นทางเข้า `feat/reservations` แล้ว — การจอง port ผูกกับเส้นทาง; 2026-11-26 การจอง core/port ทำครบ Task 1–11 บน `feat/reservations` — ดูหัวข้อ E; ยังไม่เปิด PR)

## A. งานที่ทำแล้ว (ย้อนหลังจาก git — 192 commit ถึง 2026-11-17 ก่อนงาน Bandwidth)
| ช่วงวันที่ | งาน | สถานะ | หมายเหตุ |
|---|---|---|---|
| 2026-11-09 | ขั้น 1–6 ตาม PROMPT.md: scaffold Next.js 16 + Tailwind 4 + shadcn/ui + ฟอนต์ Anuphan, Prisma schema + AuditLog append-only trigger + seed, lib/billing (ADSS ขั้นต่ำ/เพดาน, prorate, ดอกเบี้ย, cost share) พร้อม test, app shell, Dashboard จากฐานข้อมูลจริง, audit log extension + แจ้งเตือน | done | ปรับ Dashboard ต่อเนื่อง (รายได้ตามบริการ, สีประจำ 12 เขต, วันที่ พ.ศ.) |
| 2026-11-09 | นำเข้าสัญญาตัวอย่างจริง 6 ฉบับ `data/contracts/*.json` | done | ไม่แต่งข้อมูลลูกค้าเพิ่ม |
| 2026-11-09–17 | หน้าคู่สัญญา `/customers`: รายการ ค้นหา/กรอง, ฟอร์ม, ผู้ประสานงาน, ลบ, แก้ไขเขต/จังหวัด, เรียงแก้ไขล่าสุดก่อน | done | |
| 2026-11-10–17 | หน้าสัญญา `/contracts`: รายการ, สร้างสัญญา, รายละเอียด, เพิ่มเอกสารการเปลี่ยนแปลง (revision ใหม่), แก้ไข/ลบฉบับล่าสุด, กลุ่มใช้ร่วม, แนบไฟล์ + ดูตัวอย่าง PDF, แก้หัวสัญญา, ยกเลิกสัญญาตั้งแต่วันที่ระบุ + กลับมาใช้งาน, เติมเขตจากคู่สัญญา | done | ไม่เขียนทับสัญญา (REQUIREMENTS §5) |
| 2026-11-12–16 | หน้า Fiber optic `/fiber`: รายการเส้นทาง, ตาราง core ลงสีตามสถานะ, ระบุเลข core จริง, ผล OTDR/Loss, ไฟล์แนบ, ฟอร์มเส้นทาง | done | ยังไม่ทำ: ประวัติ audit ในหน้ารายละเอียด, แบ่งหน้า |
| 2026-11-23 | ลิงก์ต้นทาง/ปลายทางในหน้าเส้นทาง Fiber ไปหน้าสถานที่ | doing | branch `feat/fiber-site-links`: tsc ผ่าน; todo: ตรวจลิงก์ในเบราว์เซอร์, เทสต์ `siteIdsByName` |
| 2026-11-17 | หน้าสถานที่ `/sites`: สถานที่ ทรัพย์สิน/อุปกรณ์ (วันที่ติดตั้ง), ไฟล์บำรุงรักษา, รวมสถานที่ซ้ำ/ชื่ออื่น, ผูกกับรายการ SITE ในสัญญา | done | ผู้ใช้ยืนยันสิทธิ์: กบท.+กบข./กดส. แก้ได้ |
| 2026-12-15 | หน้าสถานที่ `/sites/[id]`: กล่องข้อมูลสถานที่ไว้บนสุดคอลัมน์ซ้าย ขนาดเท่ากล่องอื่น (ไม่มีชื่อ/วันที่สร้าง); ประวัติการเปลี่ยนแปลงในหน้า; เจ้าของทรัพย์สินเลือกได้ทุกบริษัท; ประวัติเพิ่ม/ลบทรัพย์สินบอกสถานที่และเจ้าของ; ปุ่ม "แก้ไขรายละเอียด" → "แก้ไข" | doing | branch `feat/sites-page-layout` (worktree `D:\Fiberdata-sites-layout`): tsc/eslint/vitest(25+23) ผ่าน, ตรวจบน :3010; ยังไม่ได้เทสกรณีมีแผนที่ฝัง/ชื่ออื่น; ยังไม่ได้เปิด PR; ขอ "อุปกรณ์ Bandwidth" รวมในหัวข้อทรัพย์สิน: แนะนำไม่รวม ยังรอผู้ใช้ตัดสิน |
| 2026-11-23 | หน้า Bandwidth `/bandwidth` (ดูหัวข้อ B) | done | commit 255721b, 15e1832, c658ef6 |
| 2026-11-23 | หน้าท่อร้อยสาย `/ducts` ระยะที่ 1 (ดูหัวข้อ D) | doing | branch `claude/ducts-page-2a1744` ยังไม่ commit/PR (รอผู้ใช้สั่ง) |
| 2026-12-01 | หน้าเอกสาร `/documents` (คลังเอกสารกลาง: ทุกคนดาวน์โหลด, กบท. อัปโหลด/เปลี่ยนชื่อ/ลบ) | doing | branch `feat/documents-page`: tsc/lint/vitest ผ่าน ตรวจในเบราว์เซอร์แล้ว (กบท./ผู้บริหาร/มือถือ); ยังไม่ commit/PR (รอผู้ใช้สั่ง) |
| – | ผู้ใช้งาน `/users` | ✅ เสร็จ (feat/users-page) | ทะเบียนผู้ใช้ (ตาราง AppUser) เพิ่ม/แก้ไข/เปิด-ปิดใช้งาน เฉพาะ กบท.; ยังไม่มีล็อกอินจริง

## B. หน้า Bandwidth
| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| schema + migration `20261123090000_bandwidth_devices` | done | commit 255721b |
| lib/bandwidth (standard, validate, save, load) + test | done | commit 15e1832 |
| UI `/bandwidth`, `/bandwidth/[id]` + ลิงก์ port ในหน้าสัญญา | done | commit c658ef6 |
| แสดงอุปกรณ์ Bandwidth ในหน้าสถานที่ `/sites/[id]` | done | การ์ด `SiteDevicesCard` + `loadSiteDevices` (ตรวจใน prod build แล้ว; commit แยกต่อจาก docs) |
| ตรวจ layout มือถือของตาราง port | done | ตรวจที่ความกว้าง 284px: 1 คอลัมน์ ไม่มี overflow แนวนอน (หน้าอุปกรณ์ + หน้าสถานที่) |
| รายการ "วงจรตามสัญญา" ในหน้า `/bandwidth` (ต้นทาง–ปลายทาง/จุดเดียว, Mbps, บาท/เดือน, port ที่กำหนดแล้ว) | done | ผู้ใช้แจ้งว่าหน้า Bandwidth ไม่เห็นรายละเอียดเส้นทางในสัญญา; `listCircuits` + `CircuitList`; branch `feat/bandwidth-circuits-form`; ตรวจแล้ว 27 วงจรจากสัญญาจริง |
| แก้ฟอร์ม "เพิ่มอุปกรณ์" ข้อความซ้อนกัน | done | สาเหตุ: ลูกของแผงเลื่อน (flex-col + overflow) ถูกบีบความสูง; แก้ด้วย `[&>*]:shrink-0` ในฟอร์มอุปกรณ์และแผง port; ชนิดอุปกรณ์เรียง 1 คอลัมน์ |
| หน้า `/bandwidth` เป็นรายการ "จุด" (สถานที่) เหมือนหน้า Fiber + หน้ารายละเอียดจุด `/bandwidth/[siteId]` (อุปกรณ์ในจุด/จำนวน port/สัญญาที่ใช้/วงจรของจุด) | done | ผู้ใช้สั่ง 2026-11-23; จุด = สถานที่ที่มีอุปกรณ์ หรือเป็นต้นทาง/ปลายทางของวงจรในสัญญา (จับคู่ด้วย `siteKey` กับชื่อ/ชื่ออื่นของสถานที่); `lib/bandwidth/load-points.ts`; หน้าอุปกรณ์ย้ายเป็น `/bandwidth/devices/[id]`; ตรวจแล้วใน browser (เพิ่มอุปกรณ์จากหน้าจุด → กำหนด port → เห็นในหน้าจุด → ลบ) |
| เส้นทาง Bandwidth ในหน้าสัญญาลิงก์ไปหน้าจุด `/bandwidth/[siteId]` | done | ผู้ใช้ถามว่าทำไมไม่เชื่อม (เดิมชี้หน้ารายการรวม); `loadLinePoints`; ตรวจ HTML ของ บ.2/2569 และ บ.7/2568 ลิงก์ถูกจุด, บ.1/2567 และ บ.7/2561 ปลายทางไม่ตรงสถานที่ใด → ใช้ลิงก์เดิม |
| คอลัมน์ "สัญญา" ในตารางจุด + การ์ดสัญญาในหน้าจุด ใช้รูปแบบเดียวกับ Fiber optic | done | ผู้ใช้สั่ง; ตาราง: หัว "สัญญา", เลขสัญญา (font-medium) + ชื่อบริษัทบรรทัดล่าง, ว่าง = "ยังไม่มีสัญญา"; การ์ด: "แก้ไขครั้งที่ N", ป้ายสถานะ, "วงจร n · port m"; ยังไม่ทำ "ใช้ร่วมกับ …" (ข้อมูลผู้ใช้ร่วมของรายการ) |
| หน้า `/bandwidth` เหลือ "ตารางเดียว" (1 แถว = 1 วงจร, จุดเดียวแสดงเฉพาะต้นทาง) แทนตารางจุด + ตารางวงจร | done | ผู้ใช้สั่ง 2026-11-23; คอลัมน์เหมือน Fiber: เส้นทาง/เขต/ขนาด/บาทต่อเดือน/port บนอุปกรณ์/สัญญา; ชื่อวงจรลิงก์ไปหน้าจุด (`pointId`); ลบ `PointList`/`listPoints`/ตัวกรองชนิดอุปกรณ์; หน้า `/bandwidth/[siteId]` ยังอยู่ (เข้าจากแถววงจร/หน้าสถานที่); ตรวจแล้ว 27 แถว ลิงก์จุดได้ 21 |
| หน้ารายละเอียดวงจร `/bandwidth/circuits/[lineId]` — กดชื่อวงจรในตารางแล้วเพิ่ม/แก้ไข/ลบ port ของวงจรนั้นได้ (แบบ Fiber) | done (ยังไม่ได้ทดสอบเขียนข้อมูลจริงในเบราว์เซอร์) | ผู้ใช้สั่ง 2026-11-23; ต้นทาง/ปลายทาง/ขนาด/ค่าบริการอ่านอย่างเดียว (มาจากสัญญา §5 — แก้ที่หน้าสัญญา), แก้ได้เฉพาะ port: action `saveCircuitPort` (เจ้าของ = คู่สัญญาของสัญญา, ผูกวงจรนี้เสมอ, isNew ห้ามทับ port ที่มีผู้ใช้) + `clearPort`; `getCircuit`/`lineContext`/`loadAssignDevices` ใน `load-circuits.ts`; `CircuitRow.lineId`; กดได้ทั้งแถวเหมือน Fiber (`CircuitList` ทำแถวเป็น `<Link>` เดียว ไม่มีลิงก์ซ้อน; port/สัญญาเป็นข้อความ, มี chevron ท้ายแถว, empty-state และท้ายตารางแบบ Fiber; `title` ใส่เฉพาะหน้าจุด; ถอด `linkRoutes`); หน้าจุดเข้าจากปุ่ม “หน้าจุด” ในหน้าวงจร; ปุ่ม “เพิ่มอุปกรณ์” อยู่ในหน้าวงจรด้วย (เลือกสถานที่ของวงจรให้ล่วงหน้า; สร้างแล้วไปหน้าอุปกรณ์) — ปุ่มบนหน้า `/bandwidth` ยังอยู่ ผู้ใช้ยังไม่ได้สั่งให้ถอด |
| วงจรของคู่สัญญา → ชนิดอุปกรณ์เริ่มต้นเป็น Access Switch (ผู้ใช้สั่ง 2026-11-23; ยังเลือก Router/อื่นได้) | done (branch `feat/bandwidth-default-switch`, ยังไม่ merge) | ฟอร์ม “เพิ่มอุปกรณ์” ในหน้าวงจรเริ่มที่ Access Switch 48 port (`DeviceFormButton defaultKind`); ฟอร์ม “เพิ่ม port” ในหน้าวงจรเลือกอุปกรณ์ Access Switch ตัวแรกเป็นค่าเริ่มต้น (`AssignDevice.kind`); ระบบงาน กฟภ./อื่น ๆ ที่ตั้งจากหน้าอุปกรณ์ไม่กระทบ |
| การ์ดรายละเอียดสัญญาในหน้าวงจร `/bandwidth/circuits/[id]` | done (branch `feat/bandwidth-default-switch`, ยังไม่ merge) | ผู้ใช้สั่ง 2026-11-23: เลขสัญญา (กดไปหน้าสัญญา) + สถานะ, คู่สัญญา (ลิงก์ไป /customers), ฉบับที่ใช้, วันลงนาม, เริ่ม–สิ้นสุดสัญญา, ระยะที่ของวงจรนี้ (วันที่มีผล), หมายเหตุรายการ; `ContractCard` ใน `circuits/[id]/page.tsx`, ข้อมูลจาก `getCircuit` |
| หน้าวงจรจัด layout แบบ Fiber: ซ้าย = ตาราง port ของอุปกรณ์ (48 ช่องสำหรับ Access Switch) ขวา = การ์ดสัญญา | done (branch `feat/bandwidth-default-switch`, ยังไม่ merge; ตรวจ layout/ว่างแล้ว **ยังไม่ได้ดูตาราง port จริง** เพราะ dev DB ยังไม่มีอุปกรณ์) | ผู้ใช้สั่ง 2026-11-23; `CircuitPorts` วาดช่อง port ตามอุปกรณ์ที่เลือก (ค่าเริ่มต้น: อุปกรณ์ที่วงจรใช้อยู่ → Access Switch ที่จุดของวงจร → Access Switch ตัวแรก); ช่องเข้ม=วงจรนี้ ม่วงอ่อน=ผู้ใช้อื่น ขาว=ว่าง; กดว่าง=กำหนด, กดของวงจรนี้=แก้ไข/ลบ (แผงข้าง), กดของผู้อื่น=ดูอย่างเดียว; `loadAssignDevices` ส่ง ports ของแต่ละอุปกรณ์ |
| ฟอร์ม “เพิ่มอุปกรณ์” ในหน้าวงจร: เลือกติดตั้งที่ ต้นทาง/ปลายทาง ของวงจร (ไม่มีรายการสถานที่ทั้งระบบ) + ช่องเลือกอุปกรณ์ในตาราง port แสดงเฉพาะอุปกรณ์ที่ปลายทั้งสอง | done (branch `feat/bandwidth-default-switch`, ยังไม่ merge) | ผู้ใช้ยืนยัน 2026-11-23: อุปกรณ์อยู่ได้ทั้งต้นทางและปลายทาง; `CircuitDetail.ends` + prop `siteChoices` ของ `DeviceFormButton`; ปลายที่ชื่อไม่ตรงสถานที่ในระบบเลือกไม่ได้ (บอกให้เพิ่มสถานที่/ชื่ออื่นก่อน) — **dev DB มีสถานที่แค่ 30 แห่ง วงจรหลายเส้นจึงเพิ่มอุปกรณ์จากหน้าวงจรไม่ได้จนกว่าจะเพิ่มสถานที่** |
| หน้าเส้นทาง: เส้นทางที่มีสัญญาใช้แต่ยังไม่มีอุปกรณ์ แสดงตาราง Access Switch 48 port ให้กำหนดได้เลย | done (branch `feat/bandwidth-route-default-grid`, ยังไม่ merge) | ผู้ใช้สั่ง 2026-12-01 (ลูกค้าเชื่อมที่ OT Switch); `RoutePorts` สร้างอุปกรณ์เสมือน `new:<siteId>` (ที่ปลายเส้นทางแรกที่ผูกสถานที่ — ต้นทางก่อนปลายทาง) แล้ว `saveRoutePortTx` เรียก `ensureRouteDeviceTx` สร้าง/ใช้ Access Switch ชื่อ “OT Switch” 48 port ที่สถานที่นั้นตอนบันทึก port แรก (ใช้ Access Switch เดิมที่สถานที่นั้นถ้ามี); ต้องเป็นปลายที่ผูกสถานที่ของเส้นทางนี้เท่านั้น; ไม่ผูกสถานที่เลย/ไม่มีสัญญา = ยังเป็นข้อความให้เพิ่มอุปกรณ์เอง |
| หน้าเส้นทาง: กล่อง “รอระบุ port” ของสัญญาที่ใช้เส้นทางแต่ยังไม่มี port + แผงเลือก port | done (branch `feat/bandwidth-route-default-grid`, ยังไม่ merge) | ผู้ใช้สั่ง 2026-12-01 (แบบ “ระบุเลข core” ของ Fiber); `RoutePorts` กล่องทองใต้ตาราง port, ปุ่ม “ระบุ port” เปิด `SidePanel` เลือก port ว่าง → กดแล้วบันทึกเลย (`saveRoutePort` ผูกสัญญานั้น ไม่มีฟอร์มซ้ำ); จำนวน port ที่ต้องระบุ = จำนวนวงจรของสัญญา (แสดง “รอระบุ N port / ระบุแล้ว a จาก n วงจร”) แต่ไม่บังคับ 1:1 (1 port หลายวงจรได้ เช่น VLAN); ฝั่งหน้าสัญญามีป้ายเดียวกันใน branch `feat/contracts-bandwidth-pending-port` (session หน้าสัญญา) |
| แผง port หน้าเส้นทางแบบแผง core ของ Fiber + สถานะ port ชำรุด/จอง | done (branch `feat/bandwidth-route-default-grid`, ยังไม่ merge) | ผู้ใช้สั่ง 2026-12-01 (“รายละเอียดทุกสถานะเหมือนหน้า fiber” เลือกเพิ่มชำรุด+จอง); migration `20261201090000_bandwidth_port_status` (`BandwidthPortStatus`, `ownerType` nullable); แผง: สถานะปัจจุบัน/ผู้ใช้งาน/กำหนดสถานะ (ว่าง, กฟภ. ใช้งาน, ชำรุด, จอง, บริษัทใช้งาน) + เหตุผลบังคับเมื่อชำรุด/จอง; ตารางใช้สีแดง=ชำรุด, ม่วงเส้นประ=จอง; “จอง” ในแผงนี้เปิดฟอร์มใบจองจริงของระบบการจอง (ไม่ใช่ป้ายแยก; ป้าย RESERVED เดิมยังแสดง/ปลดได้) **ฟอร์มหน้าอุปกรณ์ยังไม่มีสถานะชำรุด (todo)**; unit/int test เพิ่ม (`validate`, `port-state`, `saveRoutePortTx`) |
| อุปกรณ์ที่ยังไม่มีวงจรผูกจุด ไม่ปรากฏในรายการ `/bandwidth` | todo | เข้าได้จากหน้าสถานที่ (การ์ดอุปกรณ์) หรือหลังเพิ่มอุปกรณ์ (ไปหน้าอุปกรณ์เลย); ถ้าผู้ใช้อยากเห็นในรายการ ให้เพิ่มเป็นแถวแยก/แท็บ |
| ทะเบียนเส้นทาง Bandwidth — Task 1 schema (`BandwidthRoute`, `ServiceLineItem.bandwidthRouteId`, `BandwidthPort.routeId`) + `bandwidthRouteKey`/`findBandwidthRoute` | done | design: `docs/superpowers/specs/2026-11-26-bandwidth-routes-design.md`; branch `feat/bandwidth-routes`; migration `20261126090000_bandwidth_routes` (เพิ่มอย่างเดียว); Task 3-8 (save, UI) ยังไม่ทำ |
| ทะเบียนเส้นทาง Bandwidth — Task 2 backfill (`backfillBandwidthRoutesTx`, `npm run db:backfill-bw-routes [-- --dry-run]`) | done | int test 5 กรณี (rollback); dry-run กับ dev DB: สร้าง 53 เส้นทาง/ผูก 93 รายการ/port 0 (rollback แล้ว ยังไม่ได้รันจริง — รอผู้ใช้สั่ง) |
| ทะเบียนเส้นทาง Bandwidth — Task 3 เขียนเส้นทาง (`parseRoute`, `createRouteTx`/`updateRouteTx`/`deleteRouteTx`, actions `createRoute`/`updateRoute`/`deleteRoute`) | done (commit ในขั้น Task 3 บน `feat/bandwidth-routes`) | unit + int 6 กรณี (key ซ้ำ/ชนตอนแก้/กู้เส้นที่ซ่อน/ลบจริง-ซ่อน/สถานที่ไม่มี); หน้า `/bandwidth/routes/[id]` ที่ action redirect ไปยังไม่มี (Task 7) |
| ทะเบียนเส้นทาง Bandwidth — Task 4 port ผูกเส้นทาง (`PortInput.routeId`, `parsePort` อ่าน `routeId`, `setPortTx`/`portErrors` ตรวจเส้นทาง+สัญญา, action `saveRoutePort`) | done (commit ในขั้น Task 4 บน `feat/bandwidth-routes`) | int 6 กรณี + unit 1 กรณี; `saveCircuitPort`/หน้าวงจรเดิมยังอยู่จน Task 7 (ใช้ `lineOrigin/lineDestination` ต่อ); ลบสัญญา → port ล้าง `contractId` คง `routeId` |
| ทะเบียนเส้นทาง Bandwidth — Task 5 ฟอร์มสัญญาผูก/สร้างเส้นทาง (`bandwidthRouteErrors`/`resolveBandwidthRoutesTx` ใน `lib/bandwidth/contract.ts` ต่อ 3 จุดใน `save.ts`, `LineDraft.bandwidthRouteId`, ตัวเลือก/hint ในฟอร์ม, ลิงก์สัญญา → `/bandwidth/routes/[id]`) | done (commit ในขั้น Task 5 บน `feat/bandwidth-routes`) | int 6 กรณี (`bandwidth/contract.int.test.ts`) + view.test; ลิงก์ `/bandwidth/routes/[id]` ใช้ได้เมื่อ Task 7 ทำหน้า; backfill.int.test ปรับเลขที่สัญญาเป็น 997x (ชน deadlock กับ contracts/save.int.test) และลบเส้นที่การบันทึกสัญญาสร้างก่อน backfill |
| ทะเบียนเส้นทาง Bandwidth — Task 6 loader `listRoutes`/`loadRouteFormOptions` (`lib/bandwidth/load-routes.ts`) + หน้า `/bandwidth` เป็นตารางเส้นทาง (`route-list.tsx`) + แผง "เพิ่มเส้นทาง" (`route-form.tsx`, ใช้ซ้ำเป็นปุ่มแก้ไขใน Task 7) | done (commit ในขั้น Task 6 บน `feat/bandwidth-routes`) | int 3 กรณี (`bandwidth/load-routes.int.test.ts`); ตรวจเบราว์เซอร์: หน้าว่าง/แผงฟอร์ม 1400px+375px; ตารางที่มีข้อมูลยังไม่ได้ดูด้วยตา; ลิงก์แถว `/bandwidth/routes/[id]` ใช้ได้เมื่อ Task 7; ยังเหลือ `load-circuits`/`circuit-list` เก่าให้ Task 7/8 ลบ |
| ทะเบียนเส้นทาง Bandwidth — Task 7 หน้ารายละเอียดเส้นทาง `/bandwidth/routes/[id]` (`getRoute`, `RoutePorts`, การ์ดสัญญา/ข้อมูลเส้นทาง, ปุ่ม เพิ่มอุปกรณ์/แก้ไข/ลบ-ซ่อน) แทนหน้าวงจรเดิม + `saveRoutePortTx` + แก้ข้อค้าง Task 4/5/6 | done (commit ในขั้น Task 7 บน `feat/bandwidth-routes`) | int: getRoute 2 กรณี + saveRoutePortTx 3 กรณี + unit mode=pair; ตรวจเบราว์เซอร์ 1400px บน DB ชั่วคราว (ลบแล้ว): เพิ่มอุปกรณ์ (ค่าเริ่มต้น Access Switch 48) → เพิ่ม/แก้/ลบ port, port ผู้อื่นอ่านอย่างเดียว, เส้นทางซ่อน = แบนเนอร์+อ่านอย่างเดียว, เส้นทางไม่ผูกสถานที่ = เลือกอุปกรณ์ทั้งระบบ, ฟอร์มเส้นทางโหมดสองจุดปลายทางว่าง = error; ยังไม่ได้ดูในบทบาท EXEC (`getCurrentUser` คืน KBT เสมอ — โค้ดอ่านอย่างเดียวผ่านเส้นทางเดียวกับเส้นทางซ่อน); เหลือให้ Task 8: `load-circuits.ts` (`listCircuits`), `circuit-list.tsx` ที่ยังใช้ในหน้าจุด `/bandwidth/[id]` และลิงก์ในแถวยังชี้ `/bandwidth/circuits/[lineId]` ที่ถูกลบ |
| ทะเบียนเส้นทาง Bandwidth — Task 8 ลิงก์ข้ามหน้า + ล้างของเก่า: หน้าสัญญาแสดง port ใต้รายการด้วย `loadContractPortsByRoute` (จับด้วย `routeId` = `bandwidthRouteId`), หน้าจุด `/bandwidth/[siteId]` แสดง "เส้นทางที่ปลายผูกจุดนี้" (`Point.routes`, `listRoutes({ siteId })`, `RouteList title`), หน้าอุปกรณ์/`port-grid` ลิงก์ port ไปหน้าเส้นทาง + port เก่าที่ยังไม่ผูกแสดง "ยังไม่ผูกเส้นทาง" และมีช่องเลือกเส้นทางในฟอร์ม port; ลบ `load-circuits.ts`, `circuit-list.tsx`, `contractCircuits`/`pointIdFor`/`loadLinePoints`/`bwPoints`, การรับ/เขียน `circuit` ใน `parsePort`/`PortInput`/`portErrors` (`circuits.ts` → `site-key-map.ts` เหลือ `siteKeyMap`) | done (commit ในขั้น Task 8 บน `feat/bandwidth-routes`) | int: `listRoutes` กรองด้วยสถานที่; ปรับ validate/save test ตามการถอดวงจรเดิม; tsc/eslint สะอาด, vitest ทั้งชุดผ่าน; ตรวจเบราว์เซอร์ 1400px บน DB ชั่วคราว (ลบแล้ว) ที่ backfill แล้ว 53 เส้นทาง: ตาราง `/bandwidth`, หน้าเส้นทาง, หน้าสัญญา (ลิงก์เส้นทาง + port), หน้าจุด (ไม่มีลิงก์ตาย), หน้าอุปกรณ์ (ลิงก์เส้นทาง + port เก่า → ผูกเส้นทางด้วยมือแล้วบันทึกได้), ฟอร์มสัญญา BANDWIDTH; ยังไม่ได้ดูบทบาท EXEC/375px |
| ทะเบียนเส้นทาง Bandwidth — fix wave หลังรีวิวรวม: (I3) `setPortTx` เขียน `lineOrigin/lineDestination = null` ทุกครั้งที่ผู้ใช้บันทึก port (กัน backfill ผูกซ้ำตามข้อความเก่า); (I1) `listRoutes` ซ่อนเส้นที่เลิกใช้แล้วโดยปริยาย (`RouteRow.retired` = เคยมีรายการสัญญาแต่ไม่มีสัญญาที่ใช้และไม่มี port; เส้นที่สร้างมือไม่นับ) ปุ่ม "แสดงเส้นทางที่เลิกใช้แล้ว (n)" = `?all=1` ในหน้า `/bandwidth`, หน้าจุดซ่อนเหมือนกัน; (M2) ฟอร์ม port หน้าอุปกรณ์: เส้นทางเดิมที่ถูกซ่อนเลือกไม่ได้ + คำแนะนำ | done (commit แยกบน `feat/bandwidth-routes`) | int เพิ่ม/ปรับ: save, backfill (port ที่บันทึกใหม่ไม่ถูกผูกซ้ำ), load-routes (retired/all/siteId); ยังไม่ได้ดูปุ่มสลับ/ฟอร์มในเบราว์เซอร์ |
| **สรุปฟีเจอร์ "ทะเบียนเส้นทาง Bandwidth" (Task 1–8, branch `feat/bandwidth-routes`, design `docs/superpowers/specs/2026-11-26-bandwidth-routes-design.md`) — รอผู้ใช้สั่ง PR/merge** | done (ยังไม่ merge) | เส้นทางเป็นข้อมูลแยก ใช้ร่วมหลายสัญญา (A→B = B→A, ปลายทางว่าง = จุดเดียว, ซ่อนแทนลบเมื่อมีสัญญา/port อ้าง); สัญญาและ port ผูกด้วย id (`ServiceLineItem.bandwidthRouteId`, `BandwidthPort.routeId`) แทนการจับข้อความ; หน้า `/bandwidth` = ตารางเส้นทาง, `/bandwidth/routes/[id]` = ตาราง port + สัญญาที่ใช้ร่วม + เพิ่มอุปกรณ์ (ค่าเริ่มต้น Access Switch 48 port; อุปกรณ์ผูกสถานที่); **หลัง merge ผู้ใช้ต้องรัน** `npx prisma migrate deploy` แล้ว `npm run db:backfill-bw-routes` (และรันอีกทุกครั้งหลัง `db:seed` เพราะ seed ล้างรายการสัญญา) — dry-run บน dev DB: สร้าง ~53 เส้นทางจาก 93 รายการ เพราะนับทุกฉบับ/ทุกระยะ และชื่อที่สะกดต่างกันเป็นคนละเส้นทาง (ยังไม่มีฟีเจอร์รวมเส้นทาง) — ยังไม่ได้รัน backfill กับ dev DB |
| ล้างคอลัมน์ `BandwidthPort.lineOrigin/lineDestination` (ข้อความวงจรเดิม — ตอนนี้อ่านอย่างเดียว ใช้แสดง "ยังไม่ผูกเส้นทาง"; `delete.ts` ยัง null ตอนลบสัญญา) | todo | ทำหลังผู้ใช้ผูก port เก่าครบแล้ว: migration drop 2 คอลัมน์ + ถอด `PortRow.lineOrigin/lineDestination` + backfill ส่วน port |
| ฟีเจอร์รวมเส้นทางที่สะกดต่างกัน (เช่น "สฟฟ.บึง 1" กับ "สถานีไฟฟ้าบึง 1") | todo (ผู้ใช้ยังไม่สั่ง) | ตอนนี้ key เดียวกันเท่านั้น (ไม่สนทิศทาง/เว้นวรรค/ตัวพิมพ์) ชื่อต่างกัน = คนละเส้นทาง ให้ผู้ใช้แก้ชื่อในสัญญา/แก้เส้นทางเอง |
| ข้อค้างเล็ก ๆ จากรีวิว Task 6/7: (1) `load-routes.ts` ไม่ import `server-only` เพื่อให้ int test เรียกได้ — ควรทำ vitest alias/stub `server-only` แล้วใส่กลับ (2) ยังไม่ได้ตรวจบทบาท EXEC และหน้าจอ 375px ของหน้าเส้นทาง/จุด/อุปกรณ์ (`getCurrentUser` คืน KBT เสมอใน dev) (3) ยอดรวมการ์ดบนหน้า `/bandwidth` (RouteTotals) นับตามแถวที่กรอง ขณะที่ตัวเลขอุปกรณ์เป็นทั้งระบบ — ยืนยัน UX กับผู้ใช้ | todo | ไม่กระทบการใช้งาน |
| ออกแบบบน Superdesign canvas | todo | ข้ามในรอบแรก ใช้ layout หน้า Fiber/Sites |

## D. หน้าท่อร้อยสาย (design: `docs/superpowers/specs/2026-11-23-ducts-page-design.md`, plan: `docs/superpowers/plans/2026-11-23-ducts-page.md`)
| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| schema + migration `20261123120000_ducts_registry`, `20261123120100_ducts_subduct_fk` | done | ปลายทางไม่บังคับ, `DuctBooking.subductId` null = รอระบุ, `ServiceLineItem.conduitRouteId`, ซ่อนจุดด้วย `deletedAt` |
| lib/ducts (validate, compute, save, load, contract) + test | done | unit + int (DB จริง rollback) |
| สัญญา: จับคู่/สร้างจุด, แถวเช่าตามจำนวนท่อย่อย, คืนตอนยกเลิก/ลบ, ฟอร์ม CONDUIT, ลิงก์จากหน้าสัญญา | done | `syncDuctsTx` เรียกหลังบันทึก/แก้ไข/ลบฉบับ/กลับมาใช้งาน; `releaseDuctsTx` ตอนยกเลิก |
| UI `/ducts`, `/ducts/new`, `/ducts/[id]`, `/ducts/[id]/edit` | done | ตรวจ prod build ผ่าน SSR (curl) — แผง Browser ซ่อนอยู่ จึงยังไม่ได้ดูภาพ/มือถือจริง |
| **ผู้ใช้ตัดสินใหม่ (หลังทำเสร็จ):** ท่อย่อยไม่มีเลขให้ระบุ — แสดงแค่ เช่าไปกี่ท่อ คงเหลือกี่ท่อ (ตัดคำว่า "รอระบุ" และช่องท่อย่อยรายตัวออกจาก UI) | done | ตาราง SubDuct/MainDuct ยังสร้างอยู่แต่ UI ไม่ใช้เลขท่อย่อย |
| ระยะถัดไป: จองจากฝั่งเขต, ระยะเวลาจอง, แนบไฟล์ของการจอง (`Document.ductBookingId` มีแล้ว) | todo | schema รองรับแล้ว |

## E. การจอง core/port (design: `docs/superpowers/specs/2026-11-26-reservations-design.md`, plan: `docs/superpowers/plans/2026-11-26-reservations.md`)
branch `feat/reservations` (worktree `D:\Fiberdata-reservations`) — **ยังไม่เปิด PR / ยังไม่ push** (รอผู้ใช้สั่ง)
| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| 1. schema + migration `20261126090000_reservations` (`Reservation`, `reservationId` ที่ `CoreAssignment`/`BandwidthPort`) + labels | done | migration ใช้กับ dev DB ร่วมแล้ว; ต้อง `prisma generate` + restart dev server |
| 2. `lib/reservations` validate + compute (แผนจอง core/port, สถานะการจอง — pure; การย้าย core อยู่ใน `save.ts`) + unit test | done | `validate.ts`, `compute.ts` |
| 3. save ฝั่ง core: จอง/แก้/ย้าย/ปล่อย/ยกเลิก + `syncReservationsTx` (สถานะการจองคำนวณจากรายการ) + `FREED_CORE` | done | `lib/reservations/save.ts`; int test (DB จริง rollback) |
| 4. ผูกสัญญา/คืน core: `planLineCores`/`applyCores` ผูก core `RESERVED` (คง reservationId), ทุกจุดที่คืน core ใช้ `FREED_CORE` + sync (`assignLineCoresTx`, `applyCores`, `cancel.ts`, `delete.ts`), เอา `RESERVED` ออกจากฟอร์มสถานะ core, `setCoreStatusTx` ปฏิเสธ core ที่ถูกจอง | done | org ไม่ตรง = เตือนแต่ผูกได้; RESERVED แบบเดิมไม่มี reservationId ยังผูกได้ |
| 5. ฝั่ง port: `createPortReservationTx`/`bindPortTx`, `setPortTx`/`clearPortTx`/`movePortTx` คำนวณสถานะการจองใหม่, ตัวนับ port "จอง" แยกจาก "ใช้อยู่" | done | `portErrors` ย้ายไป `lib/bandwidth/port-check.ts` |
| 6. แจ้งเตือน `RESERVATION_CREATED` (TECH จอง → กบท.; กบท. จอง → กบข.+กดส.) พร้อม `payload.href`, งด `CORE_CHANGED` ราย core ของ core ที่ถูกจอง | done | กระดิ่งแสดงลิงก์ภายใน |
| 7. load + server actions (`app/(app)/reservations/actions.ts`; กบท.+กบข./กดส. จอง/แก้/ย้าย/ปล่อย/ยกเลิก, ผู้บริหารดูอย่างเดียว) | done | |
| 8. UI ร่วม: ฟอร์มจอง, การ์ด, แผงรายการ, ปุ่ม "การจอง (n)" (`components/reservations/*`) | done | |
| 9. UI Fiber: โหมดเลือกหลาย core, ย้าย/ปล่อย, การ์ด "จองรอผูกสัญญา", ผูกจากแผงระบุเลข, ปุ่มการจอง | done | ตรวจในเบราว์เซอร์ (KBT) แล้ว — ดูรายการใน Agent notes |
| 10. UI Bandwidth: โหมดเลือก port, แผง port ที่จอง, "ใช้ port ที่จองไว้" ในหน้าเส้นทาง `/bandwidth/routes/[id]` (จำกัดอุปกรณ์ที่ต้นทาง/ปลายทางที่ผูกของเส้นทาง; เลือกสัญญาที่ใช้เส้นทางนั้นก่อนผูก — merge main ที่มีทะเบียนเส้นทาง 2026-11-27), ปุ่มการจอง | done | ตรวจในเบราว์เซอร์ (KBT) แล้ว — ดูรายการใน Agent notes |
| 11. เอกสาร (REQUIREMENTS §2/§3/§7/§9, PLAN, Agent notes) + ตรวจรวม | done | tsc/eslint/vitest/build — ผลใน Agent notes |
| 12. แก้ตาม final review: race การจอง core/port (เขียนแบบมีเงื่อนไข + `ReservationConflict` ย้อนกลับทั้ง tx), `CORE_CHANGED` งดเฉพาะ core ที่ถูกจองอยู่, การจอง `LINKED` คง `LINKED` เมื่อสัญญาจบ, href กระดิ่งกัน `/\`, เบอร์โทรต้องมีตัวเลข | done | int test จำลอง race |
| 13. ปรับ UI ตามผู้ใช้ (2026-11-30): ตัวเลือก "จอง" ในแผง core/port ว่าง (คู่กับปุ่มเลือกหลายช่อง), ช่องคู่สัญญาพิมพ์ค้นหา (`CustomerCombobox` + `createText`), หัวข้อ "หน่วยงานที่ใช้งาน"; หน้าต่างการจองกว้าง (`SidePanel wide`) — แท็บ รอผูกสัญญา(ภายนอก)/ภายใน กฟภ./ผูกแล้ว/ยกเลิก + ค้นหา + รายการซ้าย/รายละเอียดขวา (มือถือทีละหน้า), นับวันที่จอง (>30 วันสีแดง), ปุ่มนับเฉพาะรอผูกสัญญา; "ปล่อย" ราย item ย้ายไปในฟอร์ม "แก้ไข" (ติ๊กออก → `updateReservationTx(..., remove)` ใน tx เดียว); คำแนะนำ "สัญญาของคู่สัญญาเดียวกันรอระบุ core บนเส้นทางนี้ → ผูกด้วย core ที่จอง" (`ReservationRow.suggestions`, ลิงก์ `/fiber/[id]?assign=<line>&cores=` เปิด `AssignForm` พร้อมเลือกให้) | done | int test: suggestions + แก้ไขพร้อมเอาออก; ตรวจเบราว์เซอร์ (KBT, desktop+มือถือ) |
| 14. เอกสารแนบของใบจอง (2026-11-30): `Document.reservationId` (migration `20261130090000_reservation_documents`, nullable); แนบตอนจอง (ช่อง `files` หลายไฟล์ ไม่บังคับ — เก็บไฟล์ก่อนแล้วสร้างใบ+แนบใน tx เดียว ไม่สำเร็จลบไฟล์ทิ้ง) และแนบ/แก้คำอธิบาย/ลบในรายละเอียดใบจอง (`SegmentFiles` ใช้ซ้ำ); ใช้ข้อจำกัดไฟล์เดิม (PDF/JPG/PNG ≤ 25 MB); ไฟล์ผูกกับใบ ไม่ย้ายไปสัญญา; หน้าต่างการจองเหลือแท็บ ทั้งหมด (ค่าเริ่มต้น)/รอผูกสัญญา/ภายใน กฟภ. — ใบที่ผูกสัญญา/ยกเลิกแล้วไม่แสดง (ประวัติอยู่ใน audit log) | done | int test: แนบ/แก้/ลบ + โหลดไฟล์; ตรวจเบราว์เซอร์ (KBT) |
| 15. การยืนยันการจองโดย กบข./กดส. (2026-11-30; design `docs/superpowers/specs/2026-11-30-reservation-confirmation-design.md`, plan `docs/superpowers/plans/2026-11-30-reservation-confirmation.md`): สถานะ `CONFIRMED` + `confirmedAt/confirmedBy/decisionNote` (migration `20261130120000_reservation_confirmation`); `confirmReservationTx`/`rejectReservationTx`; core รอยืนยันผูกสัญญาไม่ได้ (`isClaimableCore`); แท็บ ทั้งหมด/รอเชื่อมต่อใช้งาน/รอผูกสัญญา; แจ้งเตือนยืนยัน/ไม่รับ; ตัวสลับ role dev `DEV_AS_ROLE=TECH` | done | ตรวจเบราว์เซอร์ทั้ง กบท. และ กบข. (Fiber); ฝั่ง port ตรวจด้วย int test |
| 16. บันทึกหน่วยงานภายนอกใช้อยู่แล้ว (`observed`, 2026-11-30; design `docs/superpowers/specs/2026-11-30-observed-usage-design.md`, plan `docs/superpowers/plans/2026-11-30-observed-usage.md`): `Reservation.observed` (migration `20261130150000_reservation_observed`); ตัวเลือก "หน่วยงานภายนอกใช้อยู่" ในแผง core/port ว่าง → ใบยืนยันแล้วทันที core เป็น "ใช้งาน" รอผูกสัญญา; ป้าย "ใช้อยู่แล้ว · รอผูกสัญญา"; แจ้งเตือนอีกฝ่าย; ป้ายจุดทอง "ของคู่สัญญานี้" ในแผงระบุเลข core (`isOwnHold`) | done | ตรวจเบราว์เซอร์ Fiber (กบท.) แล้ว; ฝั่ง port ตรวจด้วย int test |
| 17. จัดระเบียบหน้าจอจอง/ใช้งาน (2026-12-01): ปุ่ม "เลือกหลาย core" ตั้งสถานะหลาย core พร้อมกัน (`setCoreStatuses`/`setCoreStatusesTx` ตรวจทุก core ก่อนเขียน) + จอง/"บริษัทใช้งาน" หลาย core ในใบเดียว; ป้ายตัวเลือก observed → "บริษัทใช้งาน"; รายการในหน้าเส้นทาง/อุปกรณ์เป็นแถวสรุปมีป้ายประเภทสี (รอเชื่อมต่อใช้งาน / จอง · รอผูกสัญญา / ใช้งานอยู่ · รอผูกสัญญา) กดเปิดรายละเอียดในแผงข้าง; ปุ่ม "การจอง (n)" → "รอดำเนินการ (n)" | done | ตรวจเบราว์เซอร์ Fiber แล้ว; ฝั่ง Bandwidth ใช้ component ร่วมแต่ยังไม่ได้เปิดดู; vitest 53 ไฟล์ / 497 เทสต์ |
| 18. สีช่อง port Bandwidth ให้ตรงแผง core (2026-12-02): จอง = ม่วงอ่อน + ขอบม่วงทึบ (ไม่ใช่เส้นประ); ในหน้าเส้นทาง port ที่ "กฟภ. ใช้งาน" (PEA) แสดงสีเขียวอมฟ้าแทนที่จะถูกทับเป็น "เส้นทางนี้"; เพิ่ม "กฟภ. ใช้งาน" ในคำอธิบายสี | done | branch `fix/bandwidth-port-pea-color`; tsc ผ่าน; ตรวจในเบราว์เซอร์แล้ว (port 3) |
| 18. "ไม่ต้องทำสัญญา" (2026-12-01): `Reservation.noContract`/`noContractReason` (migration `20261201090000_reservation_no_contract`); ปุ่ม "ไม่ต้องทำสัญญา" (เหตุผลบังคับ) / "ยกเลิกการยกเว้น" ในแผงรายละเอียดใบ; ป้ายเทา "ใช้งาน · ไม่ต้องทำสัญญา"; ไม่นับในแท็บ "รอผูกสัญญา" และไม่มีคำแนะนำผูกสัญญา | done | ตรวจเบราว์เซอร์ Fiber แล้ว (ตั้ง/ยกเลิก/ตั้งซ้ำ, นับแท็บ); int test ใหม่; vitest 53 ไฟล์ / 498 เทสต์; ยังไม่ได้ทำตัวเลือกตอนบันทึกครั้งแรก และหน้า Bandwidth ยังไม่ได้เปิดดู |
| 19. แดชบอร์ด/ประวัติ/แจ้งเตือน (2026-12-03): กราฟแนวโน้มรายได้ (`revenue-trend.tsx`), การ์ดประวัติหน้าแรก = `HistoryList` เดียวกับหน้าประวัติ (ตัดแผงรายละเอียด), ประวัติ core บอกสถานะ/เลข core/เส้นทางและรวมหลาย core ในครั้งเดียว, กระดิ่งแจ้งเตือนเรียงใหม่→เก่าไม่ย้ายรายการที่อ่านแล้ว + บรรทัดสองบอกผู้ทำ/หน้า/เวลา, ปุ่ม "ล้างตัวกรอง" การ์ดข้อมูลเขต, เปลี่ยนป้าย "รอ กบข. ยืนยัน" เป็น "รอเชื่อมต่อใช้งาน" ทั้งระบบ | done | tsc/vitest 551 ผ่าน |
| 20. มาตรฐานสีสถานะทั้งระบบ (2026-12-08): ม่วง = จอง อย่างเดียว, น้ำเงินเข้ม = บริษัทใช้งาน, เขียวอมฟ้า = กฟภ. ใช้งาน, แดง = ชำรุด, ทอง = รอ (รอระบุ/รอเชื่อมต่อใช้งาน), ขาว = ว่าง; port `OTHER` (บริษัทใช้งานที่กรอกชื่อ) เดิมเป็นม่วงปนกับ "จอง" → เป็นน้ำเงินเข้มเหมือน `CUSTOMER`; หน้าเส้นทาง port ของเส้นทางอื่นเป็นน้ำเงินจาง (`opacity-50`) ป้าย "บริษัทใช้งาน (เส้นทางอื่น)"; ป้าย "รอเชื่อมต่อใช้งาน" ใช้ `CORE_CELL.PENDING` | done | branch `fix/status-colors-standard` |
| 21. รายการเส้นทาง Bandwidth: ย้ายคอลัมน์ "สัญญา" ไปอยู่ท้ายสุด (หลัง "อุปกรณ์") ทั้งหัวตารางและแถว (2026-12-08) | done | branch `feat/bandwidth-route-list-contract-last`; แก้ `route-list.tsx` เท่านั้น |
| 22. หน้าเส้นทาง Bandwidth: port ของเส้นทางนี้แยกด้วย**กรอบเหลือง**รอบช่อง (`ROUTE_FRAME`) แทนการเปลี่ยนสี — สีพื้นเป็นสีสถานะมาตรฐานเสมอ (บริษัทใช้งานทุกเส้นทาง = น้ำเงินเข้ม, เลิกใช้น้ำเงินจาง); คำอธิบาย "เส้นทางนี้ (กรอบ)" + "บริษัทใช้งาน"; ใช้กับแผงเลือก port ด้วย; ตัวเลือกอุปกรณ์มีครบทั้งต้นทางและปลายทาง — ปลายที่ยังไม่มีอุปกรณ์ได้ OT Switch เริ่มต้น (สร้างจริงตอนบันทึก port แรก) (2026-12-08) | done | branch `feat/bandwidth-route-port-frame`; ตรวจเบราว์เซอร์แล้ว (อุดรธานี 1 → บ้านผือ) |
| 23. คู่ port ของวงจร Bandwidth (2026-12-08): หนึ่งวงจร = port ต้นทาง ↔ port ปลายทาง (`BandwidthPort.pairKey`, migration `20261208120000_bandwidth_port_pair`); เส้นทางจุดเดียวใช้ port เดียว ไม่จับคู่ (ผู้ใช้ยืนยัน); การ์ด "วงจร (คู่ port ต้นทาง ↔ ปลายทาง)" ในหน้าเส้นทาง: รายการคู่ + แยกคู่, เตือน "ยังไม่ครบคู่", ฟอร์มจับคู่จาก port ที่กำหนดให้เส้นทางแล้ว, นับเทียบจำนวนวงจรตามสัญญา; ช่อง port บอก "คู่กับ …" (aria/title) และแผง port ของเส้นทางอื่นแสดงชื่อเส้นทาง + คู่; port ที่ยังไม่มีคู่ทุกตัวมีปุ่ม "เลือก port ปลายทาง/ต้นทางให้คู่กัน" → แผง `PairPortSheet` (อีกปลายยังไม่ผูกสถานที่ = เลือกสถานที่ในแผง) → port ที่เส้นทางอื่นใช้แสดงจาง; แผง port มีปุ่มเลือก port อีกปลายให้คู่กันและหัวแผงบอกปลาย; "บริษัทใช้งาน" ที่บันทึกจากหน้าเส้นทางเป็น port ของเส้นทางนั้น (กรอบเหลือง + ปุ่มเลือก port ปลายทาง); ช่องอุปกรณ์ของตาราง port แสดงปลายที่ยังไม่ผูกสถานที่ให้เลือกและผูกสถานที่ได้ทันที (หรือเพิ่มเป็นสถานที่ใหม่ชื่อตามปลายเส้นทาง); "บันทึก port N และจับคู่": ผูกสถานที่ + สร้างอุปกรณ์ + port (ผู้ใช้งาน/สัญญาคัดลอกจาก port คู่) + จับคู่ ใน transaction เดียว | done | branch `feat/bandwidth-port-pairs`; unit + int test (รวม pairWith + rollback); ตรวจเบราว์เซอร์ถึงแผงเลือก port ปลายทาง — ยังไม่ได้กดบันทึกจริงบน dev DB; รอบ 10: port บริษัทใช้งานไม่มีส่วนผูกสัญญาในแผง + หน้า "สรุปวงจร" หลังจับคู่; รอบ 11: ถอดการ์ดวงจรออกจากหน้า (คงกล่อง "ยังไม่ครบคู่") + "แก้ไขคู่" ในแผง port (ต้องระบุเหตุผล เก็บใน audit log) |
| 24. จอง/บริษัทใช้งาน port บนอุปกรณ์เริ่มต้น (2026-12-08): แผง port หน้าเส้นทางไม่ปิดตัวเลือกเมื่ออุปกรณ์ยังเป็น `new:` — สร้าง OT Switch + ใบจองใน tx เดียว (`withRealDevice`), เทสต์ real-device.int.test.ts | ✅ ทำแล้ว (PR นี้) |
| 25. หัวข้อ "การจองและการใช้งาน" ไม่แสดง port ซ้ำ (2026-12-08): ตัด port ที่อยู่ในใบซึ่งแสดงเป็นแถวแล้วออกจากรายการผู้ใช้งาน | ✅ ทำแล้ว (PR นี้) |
| 26. ป้ายช่อง port หน้าเส้นทาง (2026-12-08): "บริษัทใช้งาน" แทน "จอง" เมื่อใบเป็นบันทึกใช้งาน | ✅ ทำแล้ว (PR นี้) |
| ที่ยังไม่ทำ: คำแนะนำผูกสัญญาฝั่ง Bandwidth, หมดอายุ/แจ้งเตือนจองค้างนาน, มุมมองรวม Fiber+Bandwidth, backfill core `RESERVED` แบบเดิมเป็นการจอง, งานเก็บกวาด UI เล็กน้อย | todo | รายละเอียดใน `AGENTS.md` |

## C. เก็บโค้ดขึ้น remote
| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| remote ในเครื่อง (bare repo `D:\Fiberdata-remote.git`, ชื่อ remote `backup`) | done | push `main` แล้ว (c658ef6); ครั้งถัดไปใช้ `git push backup main`; ไม่ชนกับ `origin` ของ GitHub |
| GitHub: ล็อกอิน `gh` (portable `%LOCALAPPDATA%\Programs\gh-cli\bin\gh.exe`) | done | ล็อกอินบัญชี Patcy-PEA (2026-11-23) ผ่าน device flow; `gh auth setup-git` แล้ว |
| สร้าง repo Private + `git push -u origin main` | done | https://github.com/Patcy-PEA/fiberdata (PRIVATE); ต่อไปใช้ `git push` (origin) และ `git push backup main` |

## D. ข้อมูลตั้งต้น / ตั้งระบบบนเครื่องอื่น
| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| ผู้ใช้ตัดสิน: ไม่เพิ่มข้อมูลตัวอย่าง แค่ให้ตั้งบนเครื่องอื่นได้ | done | 2026-11-23 |
| แก้ `prisma/seed.ts` `clear()` ให้ลบ BandwidthPort/BandwidthDevice ก่อน (เดิม seed จะพังด้วย FK เมื่อมีข้อมูล Bandwidth) | done | branch `feat/seed-setup`; ทดสอบบน DB ชั่วคราว: seed → ใส่อุปกรณ์+port → seed ซ้ำผ่าน (ลบ DB ทดสอบแล้ว) |
| เขียนขั้นตอนตั้งเครื่องใหม่ใน README (clone → .env → migrate deploy → db:seed → dev) | done | README ส่วน "ตั้งระบบบนเครื่องใหม่" |
| ย้ายข้อมูลที่ผู้ใช้กรอกแล้ว (Bandwidth, ทรัพย์สิน, ไฟล์แนบ) ไปเครื่องอื่น | todo | ยังไม่มีสคริปต์ — ปัจจุบันใช้ `pg_dump`/`pg_restore` + คัดลอก `storage/` (ระบุใน README) |

## F. ประวัติการแก้ไข (AuditLog → ภาษาไทย)
| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| ออกแบบแถวประวัติใหม่ (ผู้กระทำซ้าย, 5W บรรทัดเดียว, diff แดง/เขียว, ไอคอน/สีตามหน้า, 50 รายการ) ในแผง "ประวัติทั้งหมด" + การ์ดหน้าแรก | done | branch `feat/history-shared` |
| แยกโมดูลกลาง `lib/history/load.ts` (`loadHistory`) + `components/history/history-list.tsx` (`HistoryList`, `HistoryCard`, `Diff`) | done | ให้หน้าอื่นเรียกใช้ได้โดยไม่เขียนแถวเอง |
| การ์ดประวัติในหน้าเส้นทาง Bandwidth (เฉพาะ port + ข้อมูลเส้นทางนั้น) | done (branch `feat/bandwidth-route-history`, ยังไม่ merge) | ใช้ `loadHistory` + `HistoryCard` ผ่าน `loadRouteHistory` (`lib/bandwidth/history.ts`); ขอบเขต = port ที่อยู่บนเส้นทางตอนนี้ + port ที่เคยถูกล้างออกจากเส้นทางนี้ (หาจาก AuditLog แถวลบ `oldValue.routeId` — `removedPortIdsOfRoute`) + ตัวเส้นทางเอง (`BandwidthRoute`); อุปกรณ์/เส้นทางอื่นไม่ปน; การ์ดอยู่คอลัมน์ขวาใต้ "ข้อมูลเส้นทาง" แสดง 2 รายการแรก + "ดูทั้งหมด" สูงสุด 20 รายการ; int test `history.int.test.ts` |
| การ์ดประวัติในหน้ารายละเอียดเส้นทาง Fiber (เฉพาะ core + ข้อมูลเส้นทางนั้น) | done | branch `feat/fiber-route-history`; `HistoryCard` คอลัมน์ขวาใต้ "ข้อมูลเส้นทาง" |
| ปรับการ์ดประวัติหน้าสัญญา (`contracts/detail/audit-panel.tsx`) ให้เป็นแบบเดียวกัน | todo | ยังไม่ได้ตรวจว่าต้องแก้เท่าไร |

## G. การแจ้งเตือน (กระดิ่ง + หน้า `/notifications`) — branch `feat/notifications-page`
| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| หมวดตามหน่วยงาน `lib/notifications/categories.ts`: กบท. = รอผูกสัญญา / การจอง / ข้อมูลเปลี่ยนแปลง / ครบกำหนด; กบข. = รอยืนยันการจอง / ชำรุด / สัญญา / เอกสาร; กดส. = ชำรุด / สัญญา / เอกสาร (+ "อื่น ๆ" เมื่อมีประเภทเก่า) | done | `payload.todo` = ต้องทำต่อ; แจ้งเตือนเก่าอนุมานจากข้อความ |
| กฎใหม่ใน `rules.ts`: `ASSET_CHANGED` (เทคนิคแก้ core/port/ทรัพย์สิน/การใช้ท่อ ที่เกี่ยวกับบริษัท → กบท.), `FAULT` (core/port ชำรุด → กบข.+กดส.), `CONTRACT_CREATED`, `DOCUMENT_ADDED` (คลังเอกสาร) → กบข.+กดส.; การจอง: กบท. จอง → กบข. อย่างเดียว, เทคนิคจองให้ภายใน กฟภ. ไม่แจ้ง กบท.; ข้อความสั้น + `subject` | done | เลิกสร้าง `ROUTE_CHANGED`/`CORE_CHANGED` ให้ฝ่ายเทคนิค (แทนด้วยสัญญาใหม่/ชำรุด) |
| กระดิ่ง: ยังไม่อ่านก่อน แล้วอ่านแล้ว รวม 10 รายการ, ตัวเลขยังไม่อ่าน, ปุ่มจัดการ (ผูกสัญญา / ยืนยันการจอง) หรือ "ดำเนินการแล้ว" ตามสถานะใบจองจริง, ลิงก์ "ดูทั้งหมดแยกตามประเภท" | done | กดรายการ = อ่านแล้ว + ไปหน้าที่เกี่ยวข้อง |
| หน้า `/notifications`: แท็บประเภท + จำนวน, ตัวกรอง ทั้งหมด/ยังไม่อ่าน/อ่านแล้ว, อ่านทั้งหมวด, อ่านรายรายการ, ดูเพิ่มทีละ 30 | done | ตรวจเบราว์เซอร์ฝั่ง กบท. (desktop + mobile 375) |
| วันที่: วันนี้ / เมื่อวาน / ว/ด/ป พ.ศ. (`formatNotifDateTh`); เก็บย้อนหลัง 3 เดือน — งานประจำวันลบที่เก่ากว่า | done | |
| ส่ง `unit` ของผู้ใช้เข้า `AuditActor` ตอนเปิด auth จริง (เพื่อแยก กบข./กดส. ผู้ทำรายการ: กดส. จอง → แจ้ง กบข., ชำรุดไม่แจ้งตัวเอง) | todo | ตอนนี้เทคนิคที่ไม่ระบุหน่วยไม่แจ้งฝั่งเทคนิค |
| ตรวจฝั่ง กบข. ในเบราว์เซอร์ (`DEV_AS_ROLE=TECH`) | todo | ตรวจด้วย unit test แล้ว |

## H. หลักประกันสัญญาหลายรายการ — branch `feat/contracts-guarantee-items` (แตกจาก feat/notifications-page)
| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| โมเดล `ContractGuarantee` (revisionId, type CASH/PAPER/E_LG, amount, validFrom–validTo, note) + `DocumentKind.GUARANTEE` — migration `20261202100000_contract_guarantees` | done | ผู้ใช้สั่ง 2026-12-02: วางหลายประเภทรวมยอดได้ (เงินสด + e-LG), มีผลวันไหนถึงวันไหน, แนบไฟล์ได้ |
| `parseRevision`: `guarantees[]` → `guaranteeAmount` = ยอดรวมรายการ (ไม่มีรายการ = ช่องยอดเดิม/10% สำหรับสัญญาเก่า); save/edit/delete ฉบับเขียน-ล้างรายการในธุรกรรมเดียว | done | `writeRevisionContent` / `clearRevisionContent` |
| ฟอร์ม: การ์ด `GuaranteeEditor` (หลายแถว + ยอดรวมสด) แทนช่องหลักประกันเดี่ยว; `header.guaranteeType` ตั้งตามรายการแรก; หน้ารายละเอียด: `GuaranteeCard` (สถานะ ยังมีผล/เหลือ N วัน/หมดอายุ) | done | ไฟล์แนบใช้ช่องอัปโหลดเดิม เลือกประเภทเอกสาร "หลักประกัน" |
| แจ้งเตือน `GUARANTEE_EXPIRING` → กบท. ที่ 60 และ 30 วัน (หมวด "ใกล้ครบกำหนด") ระบุสัญญา/บริษัท — ตัวรัน `npm run notify:run` (เฉพาะฉบับล่าสุดของสัญญา ACTIVE) | done | `guaranteeExpiryNotifications` ใน rules.ts |
| ไม่มีวันหมดอายุ: `validTo` nullable (migration `20261202130000_guarantee_no_expiry`) — ติ๊ก "ไม่มีวันหมดอายุ (ไม่ต้องกรอก ถึงวันที่)" | done | ไม่เข้าการแจ้งเตือน |
| ไฟล์แนบต่อรายการ: `Document.guaranteeId` (ON DELETE SET NULL, migration `20261202150000_guarantee_files`); ฟอร์มอัปโหลดทีละไฟล์ต่อแถว; การ์ด/ป็อปโอเวอร์แสดงลิงก์ไฟล์ของรายการ; แก้ไขฉบับ relink ไฟล์เดิมไปแถวใหม่ (`editRevisionTx`) | done (ตรวจเบราว์เซอร์แล้ว; relink ยังไม่มี DB test) | ตรวจแล้วกับฉบับ 2 บ.113/2569 |
| ป้ายหัวสัญญา/ฉบับ ใช้ประเภทจากรายการของฉบับที่ดู (หลายประเภทต่อด้วย " + ") | done | ฉบับเก่าไม่มีรายการ ใช้ประเภทระดับสัญญา |
| ยังไม่ทำ: แจ้งเตือน "หมดอายุแล้ว", backfill สัญญาเก่า, DB test ของ relink ตอนแก้ไขฉบับ | todo | สัญญาเก่าแสดงเฉพาะยอดรวมเดิม |
| เมนูผู้ใช้มุมขวาบน: หน้า `/profile` (อ่านอย่างเดียวจาก `getCurrentUser`) และ `/settings/notifications` (เปิด/ปิดหมวดแจ้งเตือนต่อหน่วยงาน — model `NotificationMute`, migration `20261203100000_notification_mute`; audit ครบ; `dropMuted` ตัดแจ้งเตือนที่ปิดรับใน audit extension + scheduler) — branch `feat/profile-notification-settings` | done | ตรวจเบราว์เซอร์เดสก์ท็อป+มือถือ 375px; ยังไม่ทำ: ออกจากระบบ (รอ auth), ตั้งค่ารายบุคคล/อีเมล |

## I. ฟอร์มสัญญา: เส้นทางใหม่ / สรุปก่อนบันทึก / ปิดมาตรฐานอุปกรณ์ — branch `feat/contracts-new-route-notice`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| ทุกหมวดบริการใช้ UI แบบ Dark Fiber: แถว "มีในระบบแล้ว" (เขียว) / "เส้นทางใหม่" (มิ้น) / สถานที่ไม่รู้จัก (ม่วง); ปลายทางล็อกจนกว่าต้นทางจะรู้จัก; เส้นทาง Bandwidth/ท่อใหม่บันทึกลงทะเบียนของตัวเอง | done | `service-section.tsx`, `lib/contracts/routes.ts` (`newRoutesOf`, `pairedRoutes`), `load-form.ts` (`siteNames`) |
| ป๊อปอัปยืนยันเส้นทางใหม่ (`new-route-dialog.tsx`): ระยะ km, ลูกศร →, ปุ่ม "ยืนยัน" | done | ตรวจเบราว์เซอร์แล้ว |
| ป๊อปอัปสรุปก่อนบันทึก (`change-summary-dialog.tsx`): สร้างใหม่ (ไม่มีรายการ), เพิ่มเอกสาร/แก้ไข (รายการที่เปลี่ยน ค่าเดิม→ใหม่ จาก `edit-diff.ts`); หัวสี `tone` (สร้างใหม่ = ชมพู `fd-pink`) | done | ตรวจเบราว์เซอร์โหมดเพิ่มเอกสาร+สร้างใหม่ (ไม่บันทึกจริง) |
| "รอระบุ port" ในหน้าสัญญาเปิดแผง `pick-port-sheet.tsx` (กบท./กบข.) แทนการลิงก์ไปหน้าเส้นทาง | done | ยังไม่ทดสอบการบันทึก port จริงจากหน้าสัญญา |
| ปิดฟีเจอร์ "ใช้ค่ามาตรฐาน กฟภ." ของอุปกรณ์ Bandwidth (ฟอร์ม, หน้ารายละเอียด, ตาราง `portHint`, ชื่อแนะนำใน port grid) | done | คอลัมน์ DB `standard`/`atOffice` ยังอยู่ ยังไม่มี migration ลบ; ยังไม่ได้ดูในเบราว์เซอร์ |
| ลบช่อง "เอกสารอ้างอิง" ออกจากฟอร์ม; หมวด/แถวในหน้ารายละเอียดเรียงรายการล่าสุดขึ้นก่อน (`groupServices`) | done | ค่า `documentRefs` ใน DB ยังอยู่ |
| ยังไม่ทำ: ทดสอบบันทึกสัญญาจริงจากทุกโหมดในเบราว์เซอร์, ลบคอลัมน์ `standard`/`atOffice`/`documentRefs` ด้วย migration (ถ้าผู้ใช้ต้องการ), จับคู่แถวใน `diffRevision` ด้วย id ถ้ามีการแก้เส้นทางหลายแถวพร้อมกัน | todo | |

## J. ยืนยันการจอง → แผน/วันที่เชื่อมต่อ, วันที่ใช้งาน, ยกเลิกการเชื่อมต่อ — branch `feat/reservations-gkb-confirm-label`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| เปลี่ยนป้าย: "รอ กบข. ยืนยันจอง" (ใบ OPEN) / "รอเชื่อมต่อใช้งาน" (ใบยืนยันแล้ว ยังไม่ observed) ทั้งระบบ | done | ยังไม่ได้แก้ docs/REQUIREMENTS.md และคอมเมนต์ใน schema.prisma ให้ตรง |
| ยืนยันการจอง: ป๊อปอัปใกล้ปุ่ม ช่อง "แผนการเชื่อมต่อใช้งาน" พิมแบบ ว/ด/ปปปป พ.ศ. (พิมตัวเลขแล้วใส่ `/` ให้เอง), เว้นว่างได้ (ยังไม่ทราบแผน) → `Reservation.connectDate` (migration `20261204120000_reservation_connect_date`) | done | `parseOptionalConnectDate` ใน `lib/reservations/validate.ts` |
| รอเชื่อมต่อใช้งาน: ปุ่ม "เชื่อมต่อใช้งาน" (กบข./กดส.) → ป๊อปอัปวันที่เชื่อมต่อจริง ค่าเริ่มต้นจากแผน → `connectedAt` (migration `20261204130000_reservation_connected_at`), ใบเปลี่ยนเป็น observed = "ใช้งานอยู่ รอผูกสัญญา"; ปุ่ม "ไม่ต้องทำสัญญา" เหลือเฉพาะใบ observed | done | `connectReservation`/`connectReservationTx` |
| ยกเลิกการเชื่อมต่อ (รอเชื่อมต่อใช้งาน, กบข./กดส.): เหตุผลบังคับ → คืน core/port ทั้งใบเป็นว่าง (`cancelConnection`, ใช้ `cancelReservationTx`); audit ใส่เหตุผล | done | ตีความว่า "ยกเลิกใบทั้งใบ" ไม่ใช่ย้อนไปรอยืนยัน — รอผู้ใช้ยืนยันความหมาย |
| บันทึกว่าบริษัทใช้งานอยู่แล้ว (core/port สถานะ "บริษัทใช้งาน"): ช่อง "วันที่ใช้งาน" บังคับ → `Reservation.usedSince` (migration `20261204140000_reservation_used_since`); "รายละเอียดที่พบ" ไม่บังคับ; แสดงในแผง core/port และการ์ดใบจอง | done | `parseUsedSince`, `BeDateInput` (`components/reservations/be-date-input.tsx`) |
| แผง core: แถว "บันทึกเมื่อ · โดย" อยู่ล่างสุด (รูปแบบ `ผู้ใช้ · ว/ด/ปปปป`) | done | ยังไม่ได้ทำใน port (มี "แก้ไขล่าสุด" อยู่แล้ว) |
| แผง core กฟภ.ใช้งาน (`PEA_INTERNAL`): ช่อง "วันที่ใช้งาน" บังคับทั้งตั้งทีละ core และหลาย core → `CoreAssignment.usedSince` (migration `20261204150000_core_used_since`); แสดงแถว "วันที่ใช้งาน" ในแผงรายละเอียด; ว่าง/ชำรุดไม่เก็บวันที่ | done | `parseCoreStatus`; core 10–12 ที่บันทึกก่อนมีช่องนี้จะแสดง "-" จนกว่าจะตั้งสถานะใหม่ |
| ยังไม่ทำ: แสดงชื่อผู้ใช้แทน id (ต้องเชื่อม AppUser ตอนเปิด auth จริง), ฟอร์มแก้ไขใบเก่าให้แก้วันที่ใช้งานได้, ตรวจ flow บันทึกจริง (เชื่อมต่อ/ยกเลิกการเชื่อมต่อ/บันทึกการใช้งาน) ในเบราว์เซอร์ — ยังไม่ได้กดบันทึกเพราะฐานข้อมูลใช้ร่วมกัน | todo | ยังไม่ได้เปิด PR |

## K. ปรับข้อความ UI: "คู่สัญญา" → "บริษัท" + งานเล็กในหน้าสัญญา/Bandwidth — branch `feat/ui-company-label` (PR #36)

| งาน | สถานะ | หมายเหตุ |
|---|---|---|
| เปลี่ยนคำ "คู่สัญญา" เป็น "บริษัท" ในข้อความ UI/ฉลากทั้ง src (ไม่แตะ `src/generated`) | done | ไม่เปลี่ยนชื่อ route `/customers`, ตัวแปร และชื่อ field ใน DB |
| แผงไฟล์แนบสัญญา: เอา "เปิดเต็มจอ" ออก เหลือ "ดาวน์โหลด" | done | `contracts/detail/file-viewer.tsx` |
| หน้าสัญญา: "เทียบกับ…" ตัวหนา ขีดเส้นใต้; ฉบับแก้ไขเรียก "ข้อตกลงแก้ไขเพิ่มเติม ครั้งที่ n" | done | `change-summary.tsx`, `contracts/[id]/page.tsx` |
| แผงระบุ port Bandwidth แสดงชื่อเส้นทาง + "รวมจำนวน N port (1 วงจร = 1 port)" | done | `loadRouteNames`, `pick-port-sheet.tsx` |
| รายการสถานที่: ไม่ตัดข้อความ "เคยใช้ใน…" | done | `sites/site-list.tsx` |
| ตรวจในเบราว์เซอร์ | todo | ยังไม่ได้ตรวจ เพราะฐานข้อมูลใช้ร่วมกัน |

## L. dropdown ในฟอร์มเป็นเมนูสีขาวแบบเดียวกับตัวกรอง — branch `feat/ui-form-dropdown`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| คอมโพเนนต์ `src/components/ui/form-select.tsx` (`FormSelect`) แทน `<select>` ของเบราว์เซอร์ทั้ง 18 ไฟล์ (35 จุด); `<option>`, name, required, disabled, value/defaultValue, onChange ใช้เหมือนเดิม | done | tsc/eslint ผ่าน; ตรวจในเบราว์เซอร์แล้ว: ฟอร์มแก้ไขบริษัท (FormData ได้ค่าถูก) และป๊อปอัปเพิ่มผู้ใช้ |
| Dashboard: บรรทัดวันที่ขึ้นต้น "ข้อมูล ณ …" (`dashboard.tsx`) | done | วันที่ = วันที่เปิดหน้า (ข้อมูลคำนวณสดจากฐานข้อมูล) ไม่ใช่วันที่แก้ไขข้อมูลล่าสุด |
| ยังไม่ได้ตรวจในเบราว์เซอร์ | todo | จุดความกว้างอัตโนมัติ/อยู่ในแถว flex (`port-grid` "to", `route-ports` เลือกอุปกรณ์, `loss-history`), แผง port/Bandwidth, ฟอร์มสัญญา, `required` ของ `device-form` |
## L2. หน้าสถานที่: ซ่อนบรรทัดสัญญาใต้ชื่อ — branch `feat/sites-hide-former-contracts`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| รายการสถานที่ไม่แสดงบรรทัดเลขสัญญา/"เคยใช้ใน …"/"ยังไม่มีสัญญา" ใต้ชื่อ (`sites/site-list.tsx`) | done | ช่องค้นหายังค้นด้วยเลขที่สัญญาได้; ข้อมูล `contractNos` ยังคำนวณอยู่ |

## L3. หัวข้อ "การจองและการใช้งาน" เป็นสรุปสถานะ — branch `feat/reservations-status-summary`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| หัวข้อ "การจองและการใช้งาน N รายการ" (หน้า Fiber + Bandwidth อุปกรณ์ ใช้คอมโพเนนต์เดียวกัน) เปลี่ยนเป็นแถวสรุป จุดสี·สถานะ·จำนวน เฉพาะสถานะที่เกิดขึ้น ไม่มี "ว่าง"; แถว กฟภ. ใช้งาน (ชื่อผู้ใช้/ระบบงาน + core/port) อ่านอย่างเดียวท้ายกล่องรายการ ไม่รวมในแถวสรุป (prop `peaUsers` จากหน้า Fiber และ Bandwidth อุปกรณ์) | done | `reservations/reservation-card.tsx` (`KindSummary`, `kindOf` มี `dot`); lint ผ่าน |
| ช่อง port หน้าอุปกรณ์ Bandwidth เป็นแบบเดียวกับช่อง core ของ Fiber: สี่เหลี่ยมจัตุรัส ตัวเลขอย่างเดียว ชื่อผู้ใช้/สถานะดูจาก tooltip และแผงที่กด (`port-grid.tsx` ใช้ `coreGridCls`/`coreCellCls`) | done | รายละเอียดผู้ใช้/service type ยังอยู่ในแผงข้างและแถวรายการด้านล่าง |
| ตรวจในเบราว์เซอร์ | done | หน้า Fiber (:3032) แสดง "ใช้งานอยู่ · รอผูกสัญญา 1" ใต้หัวข้อ; หน้า Bandwidth อุปกรณ์ (:3032) แสดงแถว กฟภ. ใช้งาน ท้ายกล่องเช่นกัน |

## L4. หัวข้อ "การจองและการใช้งาน" ในหน้าเส้นทาง Bandwidth — branch `feat/bandwidth-route-reservations`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| หน้า `/bandwidth/routes/[id]` ไม่มีหัวข้อนี้ (L3 ทำแค่ Fiber + Bandwidth อุปกรณ์) → ใส่ `OpenReservationsSection` ใต้การ์ด "port บนอุปกรณ์": ใบจองที่ยังถือ port บนเส้นทางนี้ (`reservationsOfRoute` ใน `lib/reservations/load.ts`) + แถว กฟภ. ใช้งาน (port IN_USE ownerType PEA, แสดง "ชื่ออุปกรณ์ · port n"); ใบจอง/แถว กฟภ. ใช้งาน ครอบคลุม port ของอุปกรณ์ที่ปลายเส้นทางทั้งหมด (ไม่ใช่เฉพาะ port ที่ผูก routeId นี้ — `reservationsOfRoute(routeId, deviceIds)` + `pickableDevices`) เหมือนหน้าอุปกรณ์/Fiber; เพิ่มแถว "บริษัทใช้งาน" (port IN_USE ของบริษัท/อื่น ๆ — `PeaUse.kind = "COMPANY"` ในคอมโพเนนต์เดิม ป้ายสีเข้มเหมือนช่องในตาราง) ก่อนแถว กฟภ. ใช้งาน; ป้าย "กฟภ. ใช้งาน" ในแผง core (Fiber) ใช้สีเดียวกับช่องในตาราง (เอา tone เขียว success ออกจาก `core-grid.tsx`); แถวสรุปสถานะนับ "บริษัทใช้งาน n" ด้วย (จุดสีเดียวกับ IN_USE) เหมือนแถวสรุปของหน้า Fiber; แถวบริษัทใช้งานที่ผูกสัญญาแล้วแสดง "สัญญา เลขที่" (ลิงก์ไปหน้าสัญญา) ใต้ป้ายสถานะ (`PeaUse.contract`); ลบรายการ "port ที่เส้นทางนี้ใช้ (n)" ใต้ตาราง port ออกจาก `route-ports.tsx` เพราะซ้ำกับหัวข้อนี้ (ผู้ใช้สั่ง) | done | tsc/eslint ผ่าน |
| ตรวจในเบราว์เซอร์ | done | เส้นทางสถานีไฟฟ้าคลองหนึ่ง (:3034) แสดงแถว กฟภ. ใช้งาน 5 แถว (port 3,4,6,7,8) |

## M. ใบเสนอรายละเอียดค่าบริการ (ก่อนทำสัญญา) — branch `feat/quotations-proposal`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| ตาราง `Quotation`/`QuotationPhase`/`QuotationLine` (migration `20261208150000_quotations`, ใช้กับ DB ร่วมแล้วด้วย `migrate deploy`) + บันทึก/แก้/ลบใน `auditedTransaction` (`lib/quotations/save.ts`; รายการใช้ `createManyAndReturn` เพื่อให้ audit จับได้) | done | `sharedWith` เก็บชื่อย่อบริษัท ไม่มี FK (เหมือนสัญญา) |
| เมนู `/quotations` รายการ, `/quotations/new` (?customer=), `/quotations/[id]` (สรุป + ดาวน์โหลด Word/PDF), `/quotations/[id]/edit`; ฟอร์มใช้ `ServiceSection` ของฟอร์มสัญญา วันที่ไม่บังคับ แบ่งระยะได้ | done | สร้าง/แก้/ลบเฉพาะ KBT |
| เอกสาร `/api/quotations/[id]/export?format=docx|pdf`: โมเดลเดียว `lib/quotations/document.ts` → `docx.ts` (npm docx) / `pdf.ts` (pdfmake ฝัง TH Sarabun New จาก `lib/quotations/fonts`) จัดหน้าตามไฟล์ตัวอย่าง "รายละเอียดค่าบริการ.docx" (A4 ขอบ 1", 16/14pt) | done | เทียบภาพกับต้นฉบับแล้ว; ไม่ได้ทำป้ายต่อหน้า "/ ลำดับ ..." แบบต้นฉบับ (ใช้หัวตารางซ้ำทุกหน้าแทน) |
| ปุ่ม "สร้างสัญญาจากใบเสนอ" → `/contracts/new?quotation=` เติมบริษัท+ระยะ/รายการ; บันทึกสัญญาแล้วผูก `Quotation.contractId` ใน transaction เดียวกัน | done | |
| หน้าบริษัท `/customers/[id]` แสดงหัวข้อ "ใบเสนอค่าบริการ" + ปุ่มเพิ่ม | done | |
| หน้า preview แยกสีอ่อนตามประเภทบริการ (โทเคน `svc-*`) + เส้นขอบตารางเข้มขึ้น; ช่อง "หมายเหตุใต้ตาราง" ต่อประเภทบริการ/ระยะ (`QuotationPhase.sectionNotes` Json, migration `20261208170000_quotation_section_notes`) 1 บรรทัด = 1 ข้อ ต่อท้ายหมายเหตุอัตโนมัติ ทั้งหน้าเว็บ Word PDF | done | Word/PDF ไม่ใส่สี (ให้ตรงไฟล์ตัวอย่าง) |
| unit test (`lib/quotations/quotations.test.ts`, 10 tests) + typecheck/lint/test ผ่าน; ตรวจในเบราว์เซอร์ (:3047) บันทึก→export→สร้างสัญญา แล้วลบข้อมูลทดสอบ | done | |

## L6. สีพาสเทลประจำบริการ + ไอคอน KPI + แผงแยกประเภท Fiber — branch `feat/dashboard-kpi-pastel-icons`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| โทเคนพาสเทล `--fd-pastel-{pink,yellow,blue,green,purple,orange,teal}` (+`-bar`, `-ink`) ใน `globals.css` | done | ผู้ใช้สั่งโทนพาสเทล (นอกเหนือ token เดิมของ DESIGN.md) — ต้องเพิ่มเป็นโทเคน ไม่ใส่สีตรงในคอมโพเนนต์ |
| ไอคอนการ์ด KPI Dashboard พาสเทลวนตามลำดับ (`KPI_CHIPS` ใน `dashboard/tone.ts`) | done | ชมพู เหลือง ฟ้า เขียว ม่วง |
| สีกลุ่มบริการใน Dashboard (กราฟรายได้/การ์ดเขต/แผง): Fiber=เหลือง, Bandwidth=ชมพู, สถานที่=ม่วง, ท่อ=เขียว (`GROUP_TONE` ใน `lib/dashboard/load.ts`) + กราฟแนวโน้มชี้คำอธิบายสี/ส่วนแท่งแล้วเน้นกลุ่ม | done | Tone เพิ่ม pink/yellow/blue/green/purple/orange/teal |
| สีประจำประเภทบริการหน้าสัญญา/ฟอร์ม/ตัวกรอง/หน้าดูใบเสนอ (`SERVICE_DOT`/`SERVICE_TINT` ใน `contracts/badges.tsx`): DF เหลือง, Submarine ฟ้า, OPGW ส้มพีช, Wavelength เขียวมิ้นต์ฟ้า, BW ชมพู, สถานที่ ม่วง, ท่อ เขียว; วงกลมเลขหัวตารางตัวอักษร primary | done | `doc-preview.tsx` TINT ในงานนี้จะชนกับ branch `feat/quotations-dates-first-notice` ตอน merge |
| แผงรายได้ Fiber optic (กดแถวในการ์ด "ข้อมูลการใช้บริการ") แสดง "แยกตามประเภทบริการ" (DF/Submarine/OPGW/Wavelength: ยอด/สัดส่วน/จำนวนสัญญา) ก่อนรายชื่อสัญญา | done | ตรวจข้อความในเบราว์เซอร์แล้ว ยังไม่ได้ดูภาพ; ช่องยอดใต้กราฟแนวโน้มยังกดไม่ได้ (แผงใช้ตัวกรองของการ์ดเขต) |
| รายการใบเสนอ: ใต้ค่าบริการขึ้นบรรทัด "n ระยะ" เมื่อมีหลายระยะ | done | ไฟล์เดียวกับงานขยายคอลัมน์บน branch ใบเสนอ — merge แล้วดู `COLS` |
| ปรับแต่งเพิ่ม: พื้นกล่องบริการในหน้าดูใบเสนอ opacity 30%, หัวตารางเทาอ่อนมาก (`doc-preview.tsx`), การ์ด "อัตราการใช้ core ทั้งโครงข่าย" บน Dashboard เป็นพาสเทล (ใช้งาน=เขียว, รอระบุ=เหลือง, ว่าง=ฟ้า) | done | การ์ด core บน Dashboard สีต่างจากหน้า Fiber (สีสถานะมาตรฐาน) — ถ้าจะให้ตรงกันต้องตกลงชุดสี |

## L5. ใบเสนอค่าบริการ: เตือนวันที่ก่อน, เติมวันเริ่มระยะถัดไป, หมายเหตุข้อใช้ร่วมแก้ได้, ปุ่มเพิ่มแถว, หน้าดู/รายการ — branch `feat/quotations-dates-first-notice`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| แถบเตือนสีทอง "กรอกวันที่ก่อน" บนรายการค่าบริการของแต่ละระยะ ขณะ "ตั้งแต่วันที่" ยังว่าง (`quotations/quotation-form.tsx`) | done | เตือนเฉย ๆ ไม่บล็อกการกรอก/บันทึก; กฎเดิมไม่เปลี่ยน (ระยะเดียวไม่บังคับ, หลายระยะบังคับวันเริ่ม — `lib/quotations/validate.ts`); ตรวจเบราว์เซอร์แล้ว (หายเมื่อกรอกวันเริ่ม) |
| วันเริ่มของระยะถัดไปเติมให้อัตโนมัติ = วันถัดจาก "ถึงวันที่" ของระยะก่อน (ตอนกด "เพิ่มระยะ" และตอนแก้ "ถึงวันที่" ของระยะก่อน) — ตามต่อเฉพาะช่องที่ว่าง/ที่ระบบเติมให้; ผู้ใช้แก้เองแล้วไม่ทับ (`nextDayDmy` ใน `lib/quotations/validate.ts`, `autoStart`/`setEnd` ใน `quotation-form.tsx`) | done | test `nextDayDmy` ใน `quotations.test.ts`; ตรวจเบราว์เซอร์แล้ว (ข้ามปี, แก้วันสิ้นสุดซ้ำ, แก้วันเริ่มเองแล้วไม่ทับ); ลบระยะ = ล้างความจำการเติมอัตโนมัติ |
| รายการใบเสนอ: ขยายคอลัมน์ "บริษัท" (ลดคอลัมน์อื่น/ช่องว่าง, ป้ายสถานะไม่ตัดบรรทัด) ใน `quotations/quotation-list.tsx` | done | ยังไม่ได้ดูกรณีมีเลขสัญญา+ช่วงวันที่ (ตอนนี้ไม่มีใบที่ทำสัญญาแล้ว) |
| หมายเหตุใต้ตาราง: ข้อ "ลำดับที่ … ใช้ร่วมกับ …" เป็นข้อปกติแก้/ลบ/เลื่อนได้ (`shareNoteLines` ใน `lib/quotations/document.ts`; ยังไม่แก้ = ข้อใช้ร่วม + VAT ตามสด, แก้แล้ว = ใช้รายการนั้นทั้งหมด; ปุ่ม "เติมข้อ" ใน `note-list.tsx` เมื่อข้อแนะนำหาย) | done | ข้อควรรู้: ใบเสนอที่เคยแก้หมายเหตุไว้ก่อนหน้า ข้อใช้ร่วมจะไม่ออกในเอกสารจนกว่าจะกดเติมกลับ; ตรวจ tsc/test แต่ยังไม่ได้ลองกดในเบราว์เซอร์ |
| ปุ่ม "+ เพิ่มเส้นทาง/สถานที่" กดได้เมื่อแถวเดิมครบ (`rowComplete` ใน `contracts/form/service-section.tsx`) + ข้อความเตือน | done | ใช้ร่วมกับฟอร์มสัญญาด้วย (ตารางเดียวกัน) |
| หน้าดูใบเสนอ (`doc-preview.tsx`): พื้นกล่องบริการสีพาสเทลอ่อน, แถวค่าบำรุงรักษาตัวหนา, เส้นคั่นระหว่างระยะ | done | เฉพาะหน้าเว็บ ไม่แตะ Word/PDF |
| หน้ารายการใบเสนอ: ช่องค้นหา (ชื่อบริษัท/เลขที่หนังสือ/เลขสัญญา) + dropdown สถานะ เก็บใน URL (`quotations/quotation-filters.tsx`, กรองใน `quotations/page.tsx`) | done | ตรวจเบราว์เซอร์แล้ว |

## L7. Bandwidth: ปุ่ม "เลือกหลาย port" หน้าเส้นทาง (เหมือนเลือกหลาย core ของ Fiber) — branch `feat/bandwidth-port-multi-select`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| โหมดเลือกหลาย port ใน `bandwidth/route-ports.tsx` + แผง `BulkPortPanel` (ว่าง / กฟภ. ใช้งาน / ชำรุด / จอง / บริษัทใช้งาน) | done | จอง/บริษัทใช้งาน ใช้ใบจองใบเดียวครอบหลาย port (`createPortReservation`/`createObservedPortUsage` รับหลาย port อยู่แล้ว) เฉพาะเมื่อทุก port ที่เลือกว่าง; ว่าง/กฟภ./ชำรุด ใช้ action ใหม่ `saveRoutePorts` |
| `saveRoutePortsTx` (`lib/bandwidth/save.ts`): ทั้งชุดหรือไม่เลย (throw SaveRollback), ข้าม port ที่ว่างอยู่แล้วตอนล้าง, ปฏิเสธ port ที่อยู่ในใบจอง/ผูกสัญญา/เป็นของเส้นทางอื่น | done | test: `bulk-ports.int.test.ts` (4 เคส, rollback) + `bulkPickable` ใน `port-state.test.ts` |
| ตรวจในเบราว์เซอร์ | todo | ตรวจแล้ว: เปิดโหมด/เลือก port/เปิดแผง/ฟอร์มแต่ละสถานะ/validation ว่าง; ยังไม่ได้บันทึกจริงจากหน้าจอ (กันไม่ให้สร้างอุปกรณ์เริ่มต้นในฐานข้อมูลตัวอย่าง) และยังไม่ได้ตรวจกรณี port ปนหลายสถานะ + ฝั่ง กบข. |
| ยังไม่ทำ | todo | ผูกสัญญาให้หลาย port จากแผงนี้ (ใช้ "ระบุ port" ของสัญญาแทน), เลือกหลาย port ในหน้าอุปกรณ์ `/bandwidth/devices/[id]` (`port-grid.tsx`) |

## L8. ปรับหน้าตา: หัวตารางเทา, ตารางพรีวิวใบเสนอ, แผง Dashboard, ประวัติ/แจ้งเตือนแบบสรุป — branch `feat/list-header-gray`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| หัวตารางรายการ 7 หน้า (บริษัท/ใบเสนอ/สัญญา/Fiber/Bandwidth/สถานที่/ท่อ) | done | พื้น `color-mix(ink, white 95%)`, `text-[15px] font-medium` (Anuphan โหลดแค่ 400/500/600/700 จึงไม่มีน้ำหนักกลาง); ตรวจด้วย tsc + ดูหน้าใบเสนอในเบราว์เซอร์ |
| ตารางพรีวิวใบเสนอ | done | กรอบโค้งมน `rounded-lg` เส้นขอบ `ink-subtle/35`; ตารางกว้าง `calc(100%+1px)` ไม่ให้เกิดแถบเลื่อน |
| แผงรายละเอียด Dashboard | done | การ์ดสรุปม่วงพาสเทล, แท่งที่ไม่ระบุสีวน `PASTEL_BARS` (`tone.ts`) |
| ประวัติ (`lib/history/load.ts`, `audit-text.ts`, `history-list.tsx`) | done | แปลชื่อตารางใบเสนอเป็นไทย + ชื่อบริษัท; รวมใบเสนอ/ระยะ/บรรทัดเป็นรายการเดียวต่อใบ (ลบ+เพิ่มพร้อมกัน = "แก้ไข"); แก้หลายช่องของรายการเดียวรวมเป็นแถวเดียว; รูปแบบเดียวกันทุกแถว: หัว (ของอะไร) → `facts` (เส้นทาง/core+จำนวน/ผู้ขอ) → `diffs` "ช่อง: เดิม → ใหม่"; สถานะใบจองเป็นไทย + ชื่อหน่วยงาน/เส้นทาง |
| แจ้งเตือน (`lib/notifications/load.ts`) | done (ยังไม่ทดสอบกับข้อมูลจริง) | `mergeViews` รวมแจ้งเตือนเหตุเดียวกัน (หมวด+ประเภท+ผู้ทำ+วัน+บริษัท/เส้นทาง) "× n"/"และอีก n รายการ"; รายการมีปุ่มจัดการรวมเฉพาะข้อความเหมือนกัน; `markNotificationRead` รับหลาย id |
| รายการสัญญา: จำนวนระยะ + หน่วยเดือนที่หัวตาราง | done | `ContractListItem.phaseCount` (ระยะของฉบับล่าสุด) แสดง "N ระยะ" ใต้ค่าบริการเมื่อ >1; หัวคอลัมน์ "ค่าบริการ/เดือน" แถวแสดง "… บาท" |
| แจ้งเตือน: รวมเลขท้ายเป็น "port 1, 2, 3" | done | `mergeViews` — ข้อความต่างกันแค่เลขท้ายรวมเป็นลิสต์เลขเรียงน้อย→มาก; ทดสอบกับแถวทดสอบในฐานข้อมูลจริงแล้ว (ลบทิ้งแล้ว) |

## L9. การ์ดสรุปหัวรายการ: สัญญา / Fiber / Bandwidth / สถานที่ — branch `feat/contracts-summary-cards`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| คอมโพเนนต์กลาง `shell/stat-cards.tsx` | done | กรอบพาสเทลวนม่วง/ฟ้า/เขียว/เหลือง พื้นขาว (ไม่มีจุดสี), ตัวเลขใหญ่ หน่วยอยู่บรรทัดล่าง; อยู่ใต้แถวค้นหา/ตัวกรอง |
| หน้าสัญญา | done | สัญญาทั้งหมด / เขตที่สัญญาเยอะที่สุด / เขตที่ค่าบริการเยอะที่สุด / ค่าบริการทั้งหมด — `summarizeContracts` (compute.ts, Decimal, มี test) สัญญาคร่อมเขตนับเขตแรก; ยอด ≥1 ล้านย่อเป็น "x.xx ล้านบาท" |
| หน้า Fiber | done | เส้นทางทั้งหมด / core ที่ใช้งาน / เขตที่เส้นทางเยอะที่สุด / ระยะทางทั้งหมด — `totalsOf.topRegion` (มี test) |
| หน้า Bandwidth | done | เส้นทางทั้งหมด / port ที่ใช้งาน / เขตที่เส้นทางเยอะที่สุด / อุปกรณ์ทั้งหมด (คำนวณใน `RouteTotals`) |
| หน้าสถานที่ | done | สถานที่ทั้งหมด / เขตที่สถานที่เยอะที่สุด / ทรัพย์สินบริษัท / ทรัพย์สิน กฟภ. — `SiteListItem.peaAssets`; "บริษัท" = ที่ไม่ใช่ กฟภ. (CUSTOMER+OTHER); ยังไม่ได้ทดสอบกับข้อมูลทรัพย์สินจริง (ตอนนี้เป็น 0 ทั้งหมด) |
| ยังไม่ทำ | todo | หน้าท่อร้อยสาย (`ducts/route-list.tsx`) ยังเป็นการ์ดแบบเดิม |

## L10. หลายเขต/หลายจังหวัด: สัญญา → regions, บริษัท → regions/provinces (many-to-many) — branch `feat/schema-multi-region-province`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| schema + migration `20261209110000` | done | `Contract.regions`, `Customer.regions`, `Customer.provinces` แทนคอลัมน์เดี่ยว; migration คัดลอกค่าเดิมเข้าตารางเชื่อมก่อนลบคอลัมน์ (ตรวจแล้ว 8/4/4 แถวตรงของเดิม) |
| ฟอร์มบริษัท / แก้หัวสัญญา / เพิ่มบริษัทด่วนในฟอร์มสัญญา | done | คอมโพเนนต์ `customers/multi-pick.tsx` (ชิป + ช่องเพิ่ม, ส่งเป็น hidden input ซ้ำ → `FormData.getAll`) |
| รายการ/รายละเอียดสัญญา-บริษัท, Dashboard | done | อ่านเขตจากรายการหลายค่า (รวมกับเขตจากช่วงสายเหมือนเดิม) |
| เขตตั้งต้นของช่วงสาย/เส้นทาง/สถานที่ที่สร้างใหม่ตอนบันทึกสัญญา | done | ใช้เมื่อสัญญามีเขตเดียวเท่านั้น; หลายเขต = ไม่ใส่ (ไม่เดา) |
| นำเข้า Excel `ข้อมูลสัญญา กบท.xlsx` | todo | ขั้นถัดไป: สคริปต์ dry-run ก่อน แล้วค่อยเขียนลงฐานข้อมูล |

## L11. ส่งมอบงาน: export DB, Docker, แผน rollout (MacBook) — branch `docs/rollout-mac-docker`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| `npm run db:export` ข้ามแพลตฟอร์ม + กฎใน CLAUDE.md | done | PR #71; ทดสอบบน Windows แล้ว |
| docker-compose (db, db-test), `test:docker`, `db:restore-check` | untested | เขียนแล้ว ยังไม่เคยรัน (ไม่มี Docker ในเครื่องที่ทำ) |
| `docs/ROLLOUT.md` ตั้งเครื่อง Mac + แผน prod | done | ขั้น 0 ของแผน prod ต้องตัดสินใจ host/auth/ที่เก็บไฟล์ |
| ทดสอบสคริปต์ Docker บน Mac แล้วลบป้าย "ยังไม่ทดสอบ" | todo | |

## L10. ปรับข้อความและสีฟอร์มใบเสนอ/สัญญา — branch `feat/quotation-form-tweaks`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| placeholder เลขที่หนังสือ ตัดคำว่า "เช่น", ตัดคำอธิบายใต้ "สิ่งที่ส่งมาด้วย ลำดับที่" | done | `quotation-form.tsx`; ตรวจในเบราว์เซอร์แล้ว |
| หัวตาราง + แถว "รวม" ของแต่ละบริการใช้สีอ่อนตามประเภทบริการ (`HEAD_TINT`) | done | `contracts/form/service-section.tsx` ใช้ร่วมกับฟอร์มสัญญาและใบเสนอ; ยังไม่ได้เห็นบนหน้าจอเพราะต้องเพิ่มรายการก่อน |
| ปุ่ม "เพิ่มข้อ" ใต้หมายเหตุใบเสนอ → "เพิ่มหมายเหตุ" | done | `quotations/note-list.tsx`; ฟอร์มสัญญาไม่มีรายการหมายเหตุแบบนี้ |

## L11. Dashboard: ชื่อกล่องสัญญาตามเขตที่เลือก — branch `feat/dashboard-contracts-region-title2`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| กล่อง "สัญญาในเขต (N)" ใน `dashboard/region-card.tsx` → "สัญญาทุกเขต (N)" / "สัญญาเขต กฟฉ.3 (N)" ตามตัวกรองเขต | done | ตรวจในเบราว์เซอร์ทั้งสองกรณีแล้ว |
| พื้นหลัง/กรอบการ์ดตามสีเขตที่เลือก (`regionTint` ใน `dashboard/tone.ts`; ทุกเขต = ม่วงเดิม) | done | ตรวจ กฟฉ.3 แล้ว |

## L12. ใบเสนอ: สร้างเส้นทางใหม่ตอนบันทึก — branch `feat/quotation-create-routes`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| `quotations/save.ts` เรียก resolver เดียวกับสัญญา (Fiber/Bandwidth/ท่อ): ต้นทาง/ปลายทางที่ไม่มีในทะเบียน → สร้างใหม่ (เขตว่าง, note "สร้างจาก ใบเสนอเลขที่ … หรือ ใบเสนอค่าบริการ") แล้วผูก id ลงรายการ | done | `save.int.test.ts` (rollback) ผ่าน |
| ข้อความกล่อง "เส้นทางใหม่" ในฟอร์มเปลี่ยนเป็น "เมื่อบันทึก" (ใช้ร่วมกับฟอร์มสัญญา) | done | |
| modal "ระบบจะเพิ่มเส้นทางใหม่ N เส้นทาง" ก่อนบันทึกใบเสนอ (ใช้ `NewRouteDialog` ร่วมกับสัญญา; logic หาเส้นทางใหม่แยกเป็น `lib/contracts/new-routes.ts`) | done | ตรวจในเว็บแล้ว: ยืนยัน → บันทึก |

## L13. ใบเสนอ: ประเภทเอกสาร + สัญญาเดิม + สรุปหลักประกัน — branch `feat/quotation-contract-link`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| migration `20261210100000_quotation_contract_link`: `Quotation.revisionType` (ORIGINAL=สัญญาใหม่/AMENDMENT/ATTACHMENT_CHANGE), `baseContractId`, `contractEnd` | done | ต้อง `migrate deploy` + `generate` + restart dev server |
| ฟอร์มใบเสนอ: เอาเลขที่/วันที่หนังสือ มท. ออกจากฟอร์ม (คอลัมน์เดิมคงไว้), เลือกประเภทเอง, เลือกสัญญาเดิม → "ครั้งที่ N ต่อจากครั้งที่ N-1" (นับต่อเนื่องข้ามข้อตกลง/เอกสารแนบท้าย), ปุ่มดึงรายการของระยะที่มีผลปัจจุบัน, วันสิ้นสุดสัญญา (สัญญาใหม่) | done | ตรวจในเว็บแล้ว |
| `lib/quotations/guarantee.ts` + `GuaranteeCard` (ฟอร์ม + หน้ารายละเอียด): มูลค่าทั้งสัญญา, หลักประกัน 10% ปัดขึ้น, เทียบหลักประกันเดิมของสัญญา | done | golden test ตัวอย่างหนังสือ มท. สยาม ไชน์นิ่ง = 447,031 |
| หน้ารายละเอียด/รายการแสดงประเภท; ปุ่ม "เพิ่มข้อตกลงแก้ไข/เอกสารแนบท้ายในสัญญา" → `/contracts/[id]/revise?quotation=` ตั้งรายการและประเภทตามใบเสนอ | done | ยังไม่ผูกใบเสนอกับ revision หลังบันทึก (ไม่มี `contractId` ให้ฉบับแก้ไข) |
| คอลัมน์บริษัทในรายการใบเสนอกว้างขึ้น (สัญญาแคบลง) | done | |
| ฟอร์ม: ทุกระยะบังคับวันเริ่ม/วันสิ้นสุด (ตัดช่อง "สัญญามีผลถึงวันที่" — `Quotation.contractEnd` เหลือในฐานแต่ไม่ใช้); ฉบับล่าสุดของสัญญาเป็นเอกสารแนบท้าย → ห้ามเลือกข้อตกลงแก้ไข (ฟอร์ม+`partnerErrors`); เปลี่ยนบริษัทล้างสัญญาที่เลือก; ชื่อประเภทนำหน้า "ครั้งที่ N"; เลือกสัญญาด้วย `FormSelect`; ตรวจไม่ผ่านขึ้นรายการเหตุผลกดไปช่องนั้น + เลื่อนไปช่องแรกที่ผิดอัตโนมัติ | done | ตัด hint ใต้ตัวเลือกประเภทแล้ว |
| รายการใบเสนอ: คอลัมน์ บริษัท / ประเภทสัญญา (+ครั้งที่) / เลขที่สัญญา / ระยะเวลา / ค่าบริการ / สถานะ (จัดทำแล้ว/ยังไม่จัดทำ — ข้อตกลง/แนบท้ายคำนวณจากครั้งที่ N = ครั้งล่าสุดของสัญญา ณ วันทำใบเสนอ +1 ว่ามีในสัญญาแล้วหรือไม่; ยังไม่มีลิงก์ใบเสนอ→ฉบับที่สร้างจริง) | done | ถ้าต้องแม่นยำต้องเพิ่มคอลัมน์ลิงก์ (migration) |
| หน้ารายละเอียด: การ์ด "สรุปการเปลี่ยนแปลงจากเดิม" (`lib/quotations/diff.ts` + `change-summary.tsx` เทียบกับบริการปัจจุบันของสัญญาเดิม จับคู่ด้วย ประเภท+ต้นทาง+ปลายทาง; มีเทสต์); หน้ายืนยันเพิ่มเอกสารในสัญญาไม่ขึ้น "ระยะที่ 1" เมื่อมีระยะเดียว | done | |

## L14. ใบเสนอ: ลิงก์สัญญาเดิม + รวมค่าบริการ + ยอดเปลี่ยนแปลงรวมค่าขั้นต่ำ — branch `feat/quotation-change-links`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| เลขสัญญาในการ์ด "สรุปการเปลี่ยนแปลงจากเดิม" กดไปหน้าสัญญาได้ (`PageHeader.description` รับ ReactNode) | done | |
| `DocPhase.monthlyTotal` + แถว "รวมค่าบริการ" ท้ายรายการบริการในหน้ารายละเอียดใบเสนอ (เฉพาะหน้าเว็บ ไม่กระทบ Word/PDF) | done | หลายระยะ = รวมท้ายแต่ละระยะ |
| `diffServices` รับยอดรวมจริงของระยะ (รวมค่าปรับขั้นต่ำ ADSS) + แถว "ค่าบริการขั้นต่ำ Dark Fiber (ADSS)" ในตารางส่วนต่าง | done | เดิมยอดรวมไม่ตรงกับหัวใบเสนอ |

## L17. ปุ่มซ่อน/ลบ/แก้ไขให้สอดคล้องกัน + ประวัติหลักประกัน + เทียบกับต้นฉบับรวม core/วงจร — branch `feat/ui-actions-and-contract-compare`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| กล่องยืนยันหน้า Fiber/ท่อร้อยสาย: หัวข้อ/ปุ่มยืนยัน/ข้อความระหว่างทำตามปุ่ม ("ซ่อน" vs "ลบ") | done | เดิมปุ่มเป็น "ซ่อน" แต่กล่องเขียน "ลบ…/ยืนยันลบ" |
| หน้าสถานที่: กล่องยืนยันบอกเหตุผลที่ซ่อนแทนลบ (`SiteDetail.historyReasons` เช่น เส้นทาง Bandwidth 1 เส้น); ปุ่มซ่อน/ลบอยู่ขวาปุ่มแก้ไข | done | เดิมดูเหมือนไม่มีอะไรอ้างถึงเพราะหน้าไม่แสดงเส้นทาง Bandwidth |
| ปุ่ม "แก้ไข" ของสถานที่/เส้นทาง Bandwidth เหลือคำว่า "แก้ไข" (ปุ่มเพิ่มและหัวแผงคงเดิม) | done | |
| หน้าบริษัท: ปุ่ม "ลบ" ย้ายไปหัวหน้าข้างปุ่มแก้ไข (ตัดการ์ดแดงด้านล่าง) กล่องยืนยันเดิม | done | ลบจริง (cascade) ไม่มีซ่อน |
| หน้าสัญญา: ป๊อปอัปหลักประกันเป็น "ประวัติหลักประกัน ตั้งแต่ต้นฉบับ" (ยอดรวมและรายการของทุกฉบับ ไฮไลต์ฉบับที่ดู) | done | `GuaranteeSummary` รับ `history`/`selected` |
| หน้าสัญญา "เทียบกับต้นฉบับ": รายการเดิมที่ core/วงจร/Mbps เปลี่ยนขึ้นบรรทัด ป้าย เพิ่มขึ้น/ลดลง/แก้ไข(ปน) เช่น "จำนวน 4 core → 1 core (ลดลง 3 core)" (`changeSummary().changed`) | done | มีเทสต์ใน `view.test.ts` |

## L16. ใบเสนอ: จัดทำแล้วแก้ไขไม่ได้ + ครั้งที่ตรงกับใบเสนอ + ป้ายสรุป — branch `feat/quotation-made-lock`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| ใบเสนอที่จัดทำแล้ว (สร้างสัญญาใหม่แล้ว หรือมีข้อตกลง/แนบท้ายครั้งนั้นในสัญญาเดิม) แก้ไขไม่ได้: ปุ่ม "แก้ไข" disabled ในหน้ารายละเอียด, หน้า `/edit` แสดง ReadOnly, `saveQuotation` ปฏิเสธ (`isQuotationMade` ใน `lib/quotations/load.ts`) | done | ปุ่มลบยังใช้ได้; ลบใบเสนอไม่กระทบสัญญา/Revision |
| หัวหน้ารายละเอียดและการ์ดหลักประกันใช้ "ครั้งที่" ของใบเสนอเอง (`loadQuotationSlot` + `proposedRevisionNo` ใช้ร่วมกับหน้ารายการ) แทน "ครั้งล่าสุด+1" ของสัญญา; ฉบับที่จัดทำแล้วถูกตัดออกจากฐานคำนวณหลักประกันไม่ให้นับซ้ำ | done | เดิมโชว์ "ครั้งที่ 2" ทั้งที่จัดทำเป็นครั้งที่ 1 |
| ปุ่มสถานะ "จัดทำแล้ว: … ครั้งที่ N · เลขสัญญา" ลิงก์ไป `/contracts/[id]` แทนปุ่มเพิ่มข้อตกลง | done | ยังไม่ลิงก์ลงฉบับ (Revision) ตรงๆ เพราะไม่มีลิงก์ใบเสนอ→Revision |
| เปลี่ยนป้ายสรุป: "สรุปรายการที่มีการเปลี่ยนแปลง", "รายการที่ไม่เปลี่ยนแปลง (N รายการ)", "หลักประกันตามใบเสนอราคานี้" | done | |

## L15. ใบเสนอ: แท็บ รอจัดทำสัญญา/จัดทำสัญญาแล้ว แทนคอลัมน์สถานะ — branch `feat/quotations-status-tabs`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| หน้า `/quotations`: ตัวกรองสถานะแบบดรอปดาวน์ + คอลัมน์ "สถานะ" ถูกแทนด้วยแท็บ "รอจัดทำสัญญา n" / "จัดทำสัญญาแล้ว n" (ลิงก์ `?s=done`; ไม่มี `s` = รอจัดทำ) ตัวเลขนับตามคำค้น ค้นหาไม่ล้างแท็บ | done | ใบที่จัดทำแล้วไม่ปนในรายการรอจัดทำ; `?s=waiting` เดิมยังใช้ได้ (ตกเป็นแท็บรอจัดทำ) |
| ตรวจในเบราว์เซอร์ (:3001): สลับแท็บ, ค้นหาแล้วตัวเลขแท็บเปลี่ยน, ข้อความรายการว่างแยกตามแท็บ + typecheck/lint/test ผ่าน | done | ฐานข้อมูลยังไม่มีใบที่ "จัดทำแล้ว" จึงไม่ได้เห็นแท็บจัดทำแล้วที่มีแถว (ตรรกะเดียวกับเดิม `made` ใน `lib/quotations/load.ts`) |

## L16. ใบเสนอ (หน้ารายละเอียด): ปุ่มดาวน์โหลดเดียว, ย้ายปุ่มแก้ไข, แยกประเภทบริการในตารางสรุป — branch `feat/quotation-detail-actions`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| ปุ่ม "ดาวน์โหลด Word" + "ดาวน์โหลด PDF" รวมเป็นปุ่ม "ดาวน์โหลด" ปุ่มเดียว กดแล้วเลือก Word (.docx) / PDF (.pdf) (`components/quotations/download-menu.tsx`) | done | ลิงก์เดิม `/api/quotations/[id]/export?format=` ไม่เปลี่ยน |
| ปุ่ม "แก้ไข" ย้ายไปอยู่ข้างปุ่ม "ลบ" ชิดขวา (เฉพาะ KBT เหมือนเดิม) | done | |
| ตารางสรุปการเปลี่ยนแปลง: แยกคอลัมน์ "ประเภทบริการ" ออกจาก "ชื่อสถานที่ / เส้นทาง" (หัวคอลัมน์แรกเปลี่ยน "ประเภท" → "การเปลี่ยน"); มือถือยังแสดงประเภทบริการเป็นบรรทัดรองใต้ชื่อ | done | แถวค่าบริการขั้นต่ำ ADSS ขยายเป็น `sm:col-span-4` |
| typecheck/lint ผ่าน; ตรวจในเบราว์เซอร์ (:3001): เมนูดาวน์โหลดเปิด, ลิงก์ docx/pdf ตอบ 200, ตำแหน่งปุ่มแก้ไข, คอลัมน์ใหม่ | done | ไม่ได้ทดสอบหน้าจอมือถือ |

## L17. ใบเสนอ: ตารางคำนวณค่าบริการ (เอกสารแนบส่ง กปร.) — branch `feat/quotation-billing-sheet`

design: `docs/superpowers/specs/2026-12-14-quotation-billing-sheet-design.md` · แผน: `docs/superpowers/plans/2026-12-14-quotation-billing-sheet.md`

| ขั้น | สถานะ | หมายเหตุ |
|---|---|---|
| ฟังก์ชันคำนวณ `lib/quotations/billing-sheet.ts` (`buildBillingSheet`) + test 23 ข้อ — ตัวเลข golden ตรงตัวอย่างจริง ระยอง 1 (เดือน B 502,630.81 / ทั้งสัญญา 2,212,205.81 / หลักประกัน 221,221) และ ระยอง 5 (74,689.68 / 1,651,285.16 / 165,129) ถึงสตางค์; ยอดเดือนแรกติดลบ = "ยกเว้น" แล้วยกไปหักลบเดือนถัดไป (ผู้ใช้ตัดสิน 2026-12-14) | done | ไม่แตะ DB ใช้ฝั่ง client ได้ |
| migration `20261214100000_quotation_billing_sheet`: `Quotation.billingStartMonth` / `paidThroughMonth` (DATE nullable) + `setBillingMonthsTx` + action `saveBillingMonths` (เฉพาะ KBT, audit) + `loadSheetData` (ฉบับก่อนหน้า = เฉพาะที่ทำก่อนใบเสนอนี้) | done | int test (rollback) ผ่าน; apply แล้วที่ DB dev; **ยังไม่ export DB** |
| หน้า `/quotations/[id]/calc` (`billing-sheet-view.tsx` คำนวณสดตามเดือนที่เลือก) + ปุ่ม "เพิ่มตารางคำนวณค่าบริการ" ในหน้าใบเสนอ | done | ตรวจในเบราว์เซอร์ (:3047): ตัวเลข บ.15/2569 B=มิ.ย. 2026 = 230,915.20 ตรงสูตร, บันทึก/ล้างเดือน, เดือนนอกช่วง → กล่องเตือน; **ยังไม่ได้ดูหน้าจอมือถือ** |
| ส่งออก PDF (`billing-sheet-pdf.ts`, A4 แนวนอน) + route `/api/quotations/[id]/calc?format=pdf|xlsx` | done | route ตอบ 200 ทั้งสองชนิด; **ยังไม่ได้เปิดดูหน้าตา PDF** (เครื่องไม่มี poppler) — ตรวจโครงสร้างด้วย test |
| ส่งออก Excel (`billing-sheet-xlsx.ts`, dependency ใหม่ `exceljs`): เซลล์ป้อน B (C3)/P (C4), ที่ต้องชำระ/ผลต่างสะสม/ยอดยกไป/ผลรวม/หลักประกัน เป็นสูตร | done | ยอดเดือน B ในไฟล์ = หน้าจอ; **ยังไม่ได้เปิดใน Excel/LibreOffice จริง** (ไล่สูตรกรณียกเว้นด้วยมือ); เพิ่ม P เกินที่ส่งออกในไฟล์ไม่ได้ ต้องส่งออกใหม่ |

| ปรับหน้า `/quotations/[id]/calc` ตามผู้ใช้ (2026-12-14): ตัวเลือกเดือนเป็นตัวเลือกเดือน/ปีของระบบเอง (`month-picker.tsx` — กล่องขาว เลื่อนปี ตารางเดือน ค.ศ.) แทน `<input type=month>`, ปุ่มกลับสั้นเป็น "กลับ", ข้อความอธิบายใหม่, ปุ่ม 3 ปุ่มบนหน้าใบเสนอห่างเท่ากัน 8px (เอาเส้นคั่นออก) | done | ตรวจในเบราว์เซอร์แล้ว (:3047); **ยังไม่ได้ดูมือถือ** |
| ข้อตกลงแก้ไข/เอกสารแนบท้าย: ช่อง "ชำระไว้ถึงเดือน" เปลี่ยนเป็น **ค่าบริการเดิม (ดึงจากสัญญาเดิม แสดงตามช่วงที่เลือก) + เริ่มนับ–ถึงวันที่** (`date-picker.tsx`); เดือนเริ่มเรียกเก็บ = เดือนถัดจากวันสิ้นสุดอัตโนมัติ (ผู้ใช้ตัดสิน 2026-12-14); เดือนที่ตกครึ่งเดือน prorate ตามวัน; migration `20261214120000_quotation_paid_range` (`paidThroughMonth`→`paidToDate` + `paidFromDate`); test +5 ข้อ | done | ตรวจในเบราว์เซอร์ (:3047): บ.15/2569 เลือก 1 ม.ค.–31 ธ.ค. 2026 → B ม.ค. 2027 ยอด 259,720.20 (= 13×210,340.20 − 12×206,225.20); **ยังไม่ได้ export DB หลัง migration นี้ และยังไม่ได้ดูมือถือ** |
| สรุปยอดเดือนแรกแยกตามสัดส่วน % ของแต่ละประเภทบริการในใบเสนอ (`summary.firstDueByService`, ปัดสตางค์ให้ผลรวมเท่ายอดเป๊ะ) + พื้นเหลืองเข้ม (สีทองปุ่มหลัก) ที่กล่องยอดเดือนแรก/แถวเดือน B ในหน้าจอ PDF Excel + ข้อความ "อิงช่วงของใบเสนอนี้" ใต้ช่องเลือกวัน (ผู้ใช้สั่ง 2026-12-14) | done | ตรวจในเบราว์เซอร์: บ.15/2569 ยอด 259,720.20 = 24,695.25 + 25,405.24 + 209,619.71; **ยังไม่ได้เปิด PDF/Excel ดูสีจริง** |
| คอลัมน์ "ส่วนต่าง" รายเดือน (ค่าใหม่ − ชำระไว้; สัญญาใหม่ = ค่าบริการเต็มของเดือน) ทบรวมในยอดเดือน B + กล่องสรุปแจกแจง: ส่วนต่างย้อนหลัง (ช่วงเดือน) + ค่าบริการเดือน B = ยอดเดือน B, ประโยค "และตั้งแต่เดือน … เป็นต้นไป จะเรียกเก็บตามยอดปกติ เป็นเงิน … บาทต่อเดือน" ตามตัวอย่างเอกสารจริง (`row.diff`, `summary.arrears/arrearsFrom/arrearsTo/firstMonthCharge`) ในหน้าจอและ PDF (ผู้ใช้สั่ง 2026-12-14) | done | test +3 (RED→GREEN) ผลรวม 38,229.68 + 36,460.00 = 74,689.68; ตรวจหน้าจอแล้ว (บ.15/2569: 49,380.00 + 210,340.20 = 259,720.20); **Excel ยังไม่มีคอลัมน์ส่วนต่าง** และ **ยังไม่ได้เปิด PDF ดูจริง** |
| ปรับหน้าจอตามผู้ใช้: แถวเดือน B ช่องส่วนต่าง = ผลรวมส่วนต่าง `(ย้อนหลัง + เดือน B)`, กล่อง "สรุปการชำระค่าบริการ" → การ์ด 3 ประเภท → ยอดรวม → ประโยค "และตั้งแต่เดือน…", ข้อความปุ่มบันทึก + **ปุ่ม "แก้ไข" ค่าบริการเดิม/เดือน** (กรอกค่าเองใช้ทั้งช่วงที่เลือก; คอลัมน์ใหม่ `Quotation.paidMonthlyFee` migration `20261214130000_quotation_paid_monthly`, `SheetInput.paidMonthly`) | done | test +4 calc +1 int (RED→GREEN); ตรวจหน้าจอ: แก้เป็น 200,000 → ย้อนหลัง 124,082.40 รวม 334,422.60; **ยังไม่ได้ export DB หลัง migration นี้**; Excel/PDF ยังไม่มีวงเล็บ/คอลัมน์ส่วนต่างใหม่ |
| จัด PDF ใหม่ตามตัวอย่างเอกสารแนบของแผนก (บ.11/2562 เจพี เอ็นแอลแอล) (2026-12-14): A4 แนวตั้ง · ตารางรายเดือนแยก "ระยะที่ n" ก่อนเดือน B = ส่วนต่างรายเดือน (พื้นเทา) แถว B = ยอดรวม + หมายเหตุ · หน้าถัดไปแจกแจงค่าบริการเดิม/ใหม่แยกระยะและประเภทบริการ + ส่วนที่ต้องชำระในเดือน + กรอบสรุปข้อ 1–5 · `SheetResult` เพิ่ม `phases`/`oldPhases` (test 2 ข้อ) · render ตรวจด้วยตาแล้ว | done | Excel ยังเป็นรูปแบบเดิม (ยังไม่ตามตัวอย่าง) |
| ปรับรูปแบบส่งออก (2026-12-14, ผู้ใช้สั่ง): PDF แยกส่วนตาราง (ตัดหมายเหตุท้ายแถว B) กับหน้าสรุปโทนเรียบสะอาด · Excel แยกชีต `ตารางรายเดือน` / `สรุป` (สรุปอ้างสูตรจากชีตแรก) · test export 3 ข้อใหม่ | done | ยังไม่ได้เปิดไฟล์ Excel ในโปรแกรมจริง |
| ออกแบบ PDF ใหม่ (2026-12-14, ผู้ใช้สั่ง): ฟอนต์ Anuphan · ตารางย่อให้พอดี 1 หน้า · คอลัมน์ส่วนต่างกลับมา · หน้าสรุปจัดใหม่ (กล่องเหลืองนำ + ภาพรวม + ตารางย่อย) | done | ตรวจด้วยตา: สัญญา 72 เดือน (บ.15/2569) ใบเดียว; สัญญาที่มีหลายระยะ/ยาวกว่านี้ยังไม่ได้ดูจริง |
| แจกแจงค่าบริการอัตราปกติรายเดือนแยกประเภท (2026-12-14, ผู้ใช้สั่ง): `summary.normalByService` + test; แสดงใต้ประโยค 'และตั้งแต่เดือน…' ในหน้าจอ/PDF/Excel สรุป | done | ตรวจหน้าจอและ PDF แล้ว; Excel ยังไม่ได้เปิดจริง |

ข้อควรรู้: หลักประกันในตารางคิดจากค่าบริการ**ของเอกสารฉบับนี้**เท่านั้น (ตามตัวอย่างจริง) จึงต่างจากการ์ดสรุปหลักประกันในหน้าใบเสนอที่คิดทุกฉบับของสัญญา · ผู้ใช้เลือก "คำนวณใหม่ทับได้ ไม่เก็บหลายฉบับ" — ฉบับที่ส่งไปแล้วเก็บเป็น PDF แนบกับใบเสนอด้วยระบบแนบไฟล์เดิม · Google Sheet: อัปโหลด .xlsx ขึ้น Drive (ไม่ได้ต่อ Google API)

## L18. ใบเสนอ: ใบยืนยันการเชื่อมต่อระบบสื่อสาร (กดส. → กบท.) — branch `feat/quotations-connection-confirmation`

ออกแบบ: `docs/superpowers/specs/2026-12-15-connection-confirmation-design.md` · แผน: `docs/superpowers/plans/2026-12-15-connection-confirmation.md`

| งาน | สถานะ | หมายเหตุ |
|---|---|---|
| โมเดล `ConnectionConfirmation`/`ConnectionLine` + migration `20261215090000_connection_confirmation` | done | ใช้ `migrate deploy` เท่านั้น (ห้าม `migrate dev` — checksum ของ init ไม่ตรง) |
| logic บริสุทธิ์ `lib/connections`: คอลัมน์ต่อบริการ, validate (ร่าง/ส่ง), แปลงเป็นต้นร่างใบเสนอ, สิทธิ์ | done | 18 test |
| ส่งออก PDF/Word (TH Sarabun New, A4, ขอบ 1 นิ้ว) + ฟอร์มเปล่าสำหรับพิมพ์ไปกรอกมือ | done | ฟอร์มเปล่า ~3 หน้า (7 ตารางบริการ แถวว่าง 2 แถว) |
| หน้า `/connections` (รายการ + เมนูแยกเหนือใบเสนอ), `/new`, `/[id]`: ตารางแยกบริการเพิ่ม/ลดได้, ลายเซ็น วาด/อัปโหลดรูป, วันที่จัดทำ/ส่ง | done | ตรวจในเบราว์เซอร์: สร้าง → ส่ง → ถอนกลับ → ลบ → ทำใบเสนอจากใบนี้ |
| ส่งแล้ว: แจ้ง กบท. (หมวดใหม่ "รอทำใบเสนอ" `TO_QUOTE`, type `CONNECTION_SENT`); ล็อกแก้ไข; กดส./กบท. ถอนกลับเป็นร่างได้ (ต้องมีเหตุผล) | done | |
| `/quotations/new?from=<id>` เติมบริษัท+รายการ, บันทึกแล้วผูก `connection.quotationId` และสถานะ `QUOTED` ใน transaction เดียวกัน | done | หมายเลข core/port ไปอยู่ในหมายเหตุแถวของใบเสนอ |
| ผู้ใช้ role TECH (กดส./กบข.) กรอก/แก้/ส่งได้; EXEC ดูอย่างเดียว; สร้างใบเสนอจากใบเสนอได้เฉพาะ KBT | done | สิทธิ์ตาม role ไม่ดู unit (user dev TECH อยู่ unit KBK) |
| ลายเซ็นเป็นภาพ (ไม่ใช่ e-signature ตามกฎหมาย); `/api/uploads` เป็นของ กบท. อย่างเดียว จึงส่งภาพลายเซ็นเป็น data URL ผ่าน loader | done | |
| ไฟล์แนบของใบยืนยัน (ฟอร์มที่บริษัทกรอกแล้ว — เขตส่งฟอร์มเปล่าให้บริษัท แล้วอัปโหลดกลับ): `Document.connectionId` (migration `20261217090000_connection_attachments`, cascade ตามใบ), `lib/connections/files.ts`, actions แนบ/แก้คำอธิบาย/ลบ, ใช้ `SegmentFiles` ใต้ฟอร์ม; แนบ/แก้/ลบได้เฉพาะใบที่เป็นร่าง (ส่งแล้วดู/ดาวน์โหลดได้อย่างเดียว); ลบใบร่างแล้วลบไฟล์จริงใน storage ด้วย; ปุ่ม "ส่งออก" ซ่อนจนกว่าจะบันทึกร่าง | done | int test ผ่าน; หน้าแสดงแผงไฟล์แนบแล้ว แต่ยังไม่ได้ทดสอบอัปโหลดจริงในเบราว์เซอร์ |
| ปุ่ม "เพิ่มใบยืนยัน" → หน้าเลือกวิธี `/connections/new` (กรอกในระบบ `?mode=form` / แนบไฟล์ที่บริษัทกรอกมา `?mode=file`): โหมดแนบไฟล์เลือกเขต + บริษัท + ไฟล์ (PDF/JPG/PNG หลายไฟล์) → สร้างใบร่างว่าง (ไม่มีรายการบริการ) พร้อมแนบไฟล์ใน transaction เดียว (`startConnectionFromFile`) แล้วเข้าหน้าใบนั้น กรอกรายการบริการเพิ่มทีหลังได้ | done | ตรวจเบราว์เซอร์: หน้าเลือกวิธี, ฟอร์มแนบไฟล์, error เมื่อไม่เลือกเขต/บริษัท; ยังไม่ได้ทดสอบอัปโหลดจริง |
| ใบที่เริ่มจากไฟล์ (มีไฟล์แนบ ไม่มีรายการบริการ) หน้า `/connections/[id]` แสดงตัวอย่างไฟล์ (PDF/รูป) เป็นหลัก + "รายละเอียดเพิ่มเติม" สั้น ๆ (เขต/จังหวัด/บริษัท/ผู้แทน/โทร/วันที่เข้าพื้นที่) แทนฟอร์มเต็ม; ลิงก์ "กรอกรายการบริการในระบบแทน" (`?view=form`); **ส่งให้ กบท. ได้เมื่อมีไฟล์แนบ** โดยตรวจแค่เขต+บริษัท (`parseConnection(..., { hasFile })`, action นับไฟล์ใน DB); ใบที่ส่งแล้วแสดงตัวอย่างไฟล์ + สรุปอ่านอย่างเดียว; ซ่อนปุ่มส่งออก (ไฟล์คือเอกสาร); แจ้งเตือน กบท. ระบุ "แนบไฟล์" แทนจำนวนรายการ | done | unit test ผ่าน; ตรวจเบราว์เซอร์ว่าตัวอย่าง PDF + ฟอร์มสั้นแสดง แต่ยังไม่ได้กดส่งจริง |
| ปุ่ม "เพิ่มใบยืนยัน" บนหน้ารายการเป็นเมนูเลือกวิธี (กรอกในระบบ / แนบไฟล์ที่บริษัทกรอกมา) | done | ตรวจเบราว์เซอร์: เปิดเมนูและลิงก์ถูกต้อง |
| แผงไฟล์แนบอยู่ในฟอร์มใกล้ส่วนลงชื่อ (ร่าง/โหมดไฟล์/ใบที่ส่งแล้ว) และหน้ากรอกในระบบแสดงกรอบ "บันทึกร่างก่อนแล้วจะแนบไฟล์ได้" | done | ตรวจเบราว์เซอร์หน้ากรอกในระบบและใบที่ส่งแล้ว; ยังไม่ได้ทดสอบแนบไฟล์จริงบนร่าง |

- 2026-12-22 การ์ดสัญญาทั้งหมดหน้า Dashboard แสดง ใช้งาน + ยกเลิก — branch `feat/dashboard-history-notifications`

## ข้อควรรู้
- ฟอร์มแผงข้าง (`panelBody` ใน `components/fiber/side-panel.tsx`) ใช้ `*:shrink-0` — ช่องข้างในห้ามหดในกล่องเลื่อน ไม่งั้นข้อความยาวล้นทับช่องถัดไป (แก้ 2026-11-23, branch `fix/form-panel-shrink`)
- dev server :3000 ต้อง restart หลัง migrate/generate; ตรวจในเบราว์เซอร์ด้วย prod build `fiberdata-prod` (:3005)
- เทสต์ที่ใช้ dev DB ต้องกรองข้อมูลเฉพาะของตัวเอง ไม่นับทั้งตาราง — `audit.int.test.ts` ข้อ "ยกเลิกสัญญา" เคย fail เพราะ dev DB มี Notification CONTRACT_CANCELLED จริงอยู่ แก้แล้วด้วยการกรอง `payload.contractId` (branch `fix/audit-test-own-notifications`)
- PostgreSQL portable ค้างได้ (error 487): Stop-Process postmaster แล้ว `pg_ctl start`
- ไฟล์ uncommitted ของ session อื่น: `Group Invoice*` (ไม่ใช่โค้ดโปรเจกต์ ห้าม commit)
