# แผนงานและสถานะ (plan with files)

อัปเดตทุกครั้งที่สถานะเปลี่ยน — สถานะ: `todo` · `doing` · `done` · `blocked`
กติกา commit: ข้อความภาษาไทย ละเอียดพอให้ session ถัดไปทำต่อได้ (ทำอะไร/ทำไม/ผู้ใช้ตัดสินอะไร/ข้อควรรู้/ที่ยังไม่ทำ), แยก commit ต่อขั้น, commit เมื่อผู้ใช้สั่งเท่านั้น
กติกา branch: **ทุกครั้งที่แก้ฟีเจอร์ ให้แตก branch ใหม่เสมอ** ชื่อ `feat/<หน้า>-<เรื่อง>` (แก้บั๊ก `fix/…`, เอกสาร `docs/…`) แยกจาก `main` ล่าสุด, commit บน branch นั้น, push `git push -u origin <branch>` + `backup`, แล้วเปิด PR เข้า `main` — ห้าม commit ฟีเจอร์ตรงบน `main`
ข้อควรระวัง: โฟลเดอร์ `D:\Fiberdata` ใช้ร่วมกันหลาย session — การ `git switch` เปลี่ยน branch ของทุก session และพา working tree ที่แก้ค้างไปด้วย จึงให้สร้าง branch ผ่าน worktree แยก (`git worktree add ../Fiberdata-<ชื่อ> -b <branch> main`) หรือทำเมื่อไม่มี session อื่นแก้ค้างอยู่เท่านั้น
บันทึกส่งต่อระหว่าง session อยู่ที่ `AGENTS.md` ส่วน "Agent notes" — อัปเดตคู่กับไฟล์นี้ทุกครั้ง
อ่านก่อนเริ่ม: `CLAUDE.md`, `docs/REQUIREMENTS.md`, `docs/DESIGN.md`; บันทึกส่งต่อของแต่ละหน้าอยู่ใน shared notes folder (`fiber-page.md`, `sites-page.md`, `bandwidth-page.md`)

อัปเดตล่าสุด: 2026-11-26 (การจอง core/port ทำครบ Task 1–11 บน `feat/reservations` — ดูหัวข้อ E; ยังไม่เปิด PR)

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
| 2026-11-23 | หน้า Bandwidth `/bandwidth` (ดูหัวข้อ B) | done | commit 255721b, 15e1832, c658ef6 |
| 2026-11-23 | หน้าท่อร้อยสาย `/ducts` ระยะที่ 1 (ดูหัวข้อ D) | doing | branch `claude/ducts-page-2a1744` ยังไม่ commit/PR (รอผู้ใช้สั่ง) |
| – | เอกสาร `/documents`, ผู้ใช้งาน `/users` | todo/ไม่ทราบ | ยังไม่ได้ตรวจสถานะ |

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
| อุปกรณ์ที่ยังไม่มีวงจรผูกจุด ไม่ปรากฏในรายการ `/bandwidth` | todo | เข้าได้จากหน้าสถานที่ (การ์ดอุปกรณ์) หรือหลังเพิ่มอุปกรณ์ (ไปหน้าอุปกรณ์เลย); ถ้าผู้ใช้อยากเห็นในรายการ ให้เพิ่มเป็นแถวแยก/แท็บ |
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
| 10. UI Bandwidth: โหมดเลือก port, แผง port ที่จอง, "ใช้ port ที่จองไว้" ในหน้าวงจร (จำกัดอุปกรณ์ที่ปลายวงจร), ปุ่มการจอง | done | ตรวจในเบราว์เซอร์ (KBT) แล้ว — ดูรายการใน Agent notes |
| 11. เอกสาร (REQUIREMENTS §2/§3/§7/§9, PLAN, Agent notes) + ตรวจรวม | done | tsc/eslint/vitest/build — ผลใน Agent notes |
| 12. แก้ตาม final review: race การจอง core/port (เขียนแบบมีเงื่อนไข + `ReservationConflict` ย้อนกลับทั้ง tx), `CORE_CHANGED` งดเฉพาะ core ที่ถูกจองอยู่, การจอง `LINKED` คง `LINKED` เมื่อสัญญาจบ, href กระดิ่งกัน `/\`, เบอร์โทรต้องมีตัวเลข | done | int test จำลอง race |
| ที่ยังไม่ทำ: หมดอายุ/แจ้งเตือนจองค้างนาน, มุมมองรวม Fiber+Bandwidth, backfill core `RESERVED` แบบเดิมเป็นการจอง, งานเก็บกวาด UI เล็กน้อย | todo | รายละเอียดใน `AGENTS.md` |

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

## ข้อควรรู้
- ฟอร์มแผงข้าง (`panelBody` ใน `components/fiber/side-panel.tsx`) ใช้ `*:shrink-0` — ช่องข้างในห้ามหดในกล่องเลื่อน ไม่งั้นข้อความยาวล้นทับช่องถัดไป (แก้ 2026-11-23, branch `fix/form-panel-shrink`)
- dev server :3000 ต้อง restart หลัง migrate/generate; ตรวจในเบราว์เซอร์ด้วย prod build `fiberdata-prod` (:3005)
- เทสต์ที่ใช้ dev DB ต้องกรองข้อมูลเฉพาะของตัวเอง ไม่นับทั้งตาราง — `audit.int.test.ts` ข้อ "ยกเลิกสัญญา" เคย fail เพราะ dev DB มี Notification CONTRACT_CANCELLED จริงอยู่ แก้แล้วด้วยการกรอง `payload.contractId` (branch `fix/audit-test-own-notifications`)
- PostgreSQL portable ค้างได้ (error 487): Stop-Process postmaster แล้ว `pg_ctl start`
- ไฟล์ uncommitted ของ session อื่น: `Group Invoice*` (ไม่ใช่โค้ดโปรเจกต์ ห้าม commit)
