import type { TX } from "@/lib/db";
import { FREED_CORE, reservationIdsOfCoresTx, reservationIdsOfPortsTx, syncReservationsTx } from "@/lib/reservations/save";

export type ContractsDeleted = {
  contracts: number;
  revisions: number;
  lineItems: number;
  coresReleased: number;
  ductBookings: number;
  documents: number;
  /** ไฟล์จริงของเอกสารที่ลบ — ผู้เรียกลบไฟล์หลัง commit */
  fileKeys: string[];
};

/**
 * ลบสัญญาพร้อมข้อมูลที่ผูกทั้งหมด (ใช้กับกรณีบันทึกผิด) — ต้องเรียกใน auditedTransaction ด้วย tx เท่านั้น
 * ทุกแถวที่ลบ/แก้ถูกบันทึก AuditLog (ค่าเดิมทั้งแถว) โดย audit extension
 *
 * - core ที่มีเลขของรายการบริการ → ปล่อยกลับเป็น "ว่าง" (ช่วงสายไม่ถูกลบ)
 * - core "รอระบุ" (แถวไม่มีเลขที่สร้างตามสัญญา) → ลบ
 * - ท่อย่อยที่ไม่เหลือการจอง → กลับเป็น "ว่าง"
 * customerId: ลบคู่สัญญาด้วย → รวมการจอง/เอกสาร/กลุ่มใช้ร่วมที่ผูกกับคู่สัญญานั้นโดยตรง
 */
export async function deleteContractsTx(tx: TX, contractIds: string[], customerId?: string): Promise<ContractsDeleted> {
  const byCustomer = <T extends object>(clause: T) => (customerId ? [clause] : []);
  const revisionIds = (await tx.contractRevision.findMany({ where: { contractId: { in: contractIds } }, select: { id: true } })).map((x) => x.id);
  const phaseIds = (await tx.revisionPhase.findMany({ where: { revisionId: { in: revisionIds } }, select: { id: true } })).map((x) => x.id);
  const lineItemIds = (await tx.serviceLineItem.findMany({ where: { phaseId: { in: phaseIds } }, select: { id: true } })).map((x) => x.id);
  const bookings = await tx.ductBooking.findMany({
    where: { OR: [...byCustomer({ customerId }), { contractId: { in: contractIds } }] },
    select: { id: true, subductId: true },
  });
  const bookingIds = bookings.map((b) => b.id);
  const documents = await tx.document.findMany({
    where: {
      OR: [...byCustomer({ customerId }), { contractId: { in: contractIds } }, { revisionId: { in: revisionIds } }, { ductBookingId: { in: bookingIds } }],
    },
    select: { id: true, fileKey: true },
  });
  const documentIds = documents.map((x) => x.id);

  // core: แถว "รอระบุ" ไม่มีเลข → ลบ (พร้อมผล OTDR ถ้ามี), แถวมีเลข → ปล่อยว่าง
  const placeholderCores = (await tx.coreAssignment.findMany({ where: { serviceLineItemId: { in: lineItemIds }, coreNumber: null }, select: { id: true } })).map((x) => x.id);
  await tx.coreLossRecord.deleteMany({ where: { coreAssignmentId: { in: placeholderCores } } });
  await tx.coreAssignment.deleteMany({ where: { id: { in: placeholderCores } } });
  const owned = { serviceLineItemId: { in: lineItemIds } };
  const reservations = await reservationIdsOfCoresTx(tx, owned);
  const released = await tx.coreAssignment.updateMany({ where: owned, data: FREED_CORE });
  await syncReservationsTx(tx, reservations);

  await tx.routeCostShare.deleteMany({ where: { serviceLineItemId: { in: lineItemIds } } });
  await tx.siteEquipment.deleteMany({ where: { serviceLineItemId: { in: lineItemIds } } });

  // เอกสาร: ผล OTDR ที่อ้างเอกสารเหล่านี้ยังอยู่ แค่ตัดการอ้างอิง
  await tx.coreLossRecord.updateMany({ where: { documentId: { in: documentIds } }, data: { documentId: null } });
  await tx.document.deleteMany({ where: { id: { in: documentIds } } });

  await tx.ductBooking.deleteMany({ where: { id: { in: bookingIds } } });
  const subductIds = [...new Set(bookings.map((b) => b.subductId).filter((x): x is string => !!x))];
  if (subductIds.length) {
    const stillBooked = new Set((await tx.ductBooking.findMany({ where: { subductId: { in: subductIds } }, select: { subductId: true } })).map((b) => b.subductId));
    const freed = subductIds.filter((id) => !stillBooked.has(id));
    if (freed.length) await tx.subDuct.updateMany({ where: { id: { in: freed } }, data: { status: "FREE" } });
  }

  // port Bandwidth: ลบคู่สัญญาด้วย → port ของคู่สัญญานั้นกลับเป็นว่าง; ลบแค่สัญญา → port ยังเป็นของคู่สัญญา แต่ตัดสัญญา/วงจรออก
  // port ที่จองไว้: เก็บ reservationId ก่อนเขียน แล้ว sync สถานะการจองหลังเขียน
  const portReservations = await reservationIdsOfPortsTx(tx, { OR: [...byCustomer({ ownerCustomerId: customerId }), { contractId: { in: contractIds } }] });
  if (customerId) await tx.bandwidthPort.deleteMany({ where: { ownerCustomerId: customerId } });
  await tx.bandwidthPort.updateMany({ where: { contractId: { in: contractIds } }, data: { contractId: null, lineOrigin: null, lineDestination: null } });
  await syncReservationsTx(tx, portReservations);

  await tx.revisionSharePartner.deleteMany({ where: { OR: [{ revisionId: { in: revisionIds } }, ...byCustomer({ customerId })] } });
  await tx.lineSharePartner.deleteMany({ where: { OR: [{ lineItemId: { in: lineItemIds } }, ...byCustomer({ customerId })] } });
  await tx.serviceLineItem.deleteMany({ where: { id: { in: lineItemIds } } });
  await tx.revisionPhase.deleteMany({ where: { id: { in: phaseIds } } });
  await tx.contractRevision.deleteMany({ where: { id: { in: revisionIds } } });
  await tx.contract.deleteMany({ where: { id: { in: contractIds } } });

  return {
    contracts: contractIds.length,
    revisions: revisionIds.length,
    lineItems: lineItemIds.length,
    coresReleased: released.count,
    ductBookings: bookingIds.length,
    documents: documentIds.length,
    fileKeys: documents.map((d) => d.fileKey),
  };
}
