import type { TX } from "@/lib/db";

export type DeleteSummary = {
  contracts: number;
  revisions: number;
  lineItems: number;
  coresReleased: number;
  ductBookings: number;
  documents: number;
  contacts: number;
};

/**
 * ลบคู่สัญญาพร้อมข้อมูลที่ผูกทั้งหมด (ใช้กับกรณีกรอกผิด) — ต้องเรียกใน auditedTransaction ด้วย tx เท่านั้น
 * ทุกแถวที่ลบ/แก้ถูกบันทึก AuditLog (ค่าเดิมทั้งแถว) โดย audit extension
 *
 * - core ที่มีเลขของรายการบริการ → ปล่อยกลับเป็น "ว่าง" (ช่วงสายไม่ถูกลบ)
 * - core "รอระบุ" (แถวไม่มีเลขที่สร้างตามสัญญา) → ลบ
 * - ท่อย่อยที่ไม่เหลือการจอง → กลับเป็น "ว่าง"
 * คืน null ถ้าไม่พบคู่สัญญา
 */
export async function deleteCustomerCascade(tx: TX, customerId: string): Promise<DeleteSummary | null> {
  const customer = await tx.customer.findUnique({ where: { id: customerId }, select: { id: true } });
  if (!customer) return null;

  const contractIds = (await tx.contract.findMany({ where: { customerId }, select: { id: true } })).map((x) => x.id);
  const revisionIds = (await tx.contractRevision.findMany({ where: { contractId: { in: contractIds } }, select: { id: true } })).map((x) => x.id);
  const phaseIds = (await tx.revisionPhase.findMany({ where: { revisionId: { in: revisionIds } }, select: { id: true } })).map((x) => x.id);
  const lineItemIds = (await tx.serviceLineItem.findMany({ where: { phaseId: { in: phaseIds } }, select: { id: true } })).map((x) => x.id);
  const bookings = await tx.ductBooking.findMany({
    where: { OR: [{ customerId }, { contractId: { in: contractIds } }] },
    select: { id: true, subductId: true },
  });
  const bookingIds = bookings.map((b) => b.id);
  const documentIds = (
    await tx.document.findMany({
      where: {
        OR: [{ customerId }, { contractId: { in: contractIds } }, { revisionId: { in: revisionIds } }, { ductBookingId: { in: bookingIds } }],
      },
      select: { id: true },
    })
  ).map((x) => x.id);

  // core: แถว "รอระบุ" ไม่มีเลข → ลบ (พร้อมผล OTDR ถ้ามี), แถวมีเลข → ปล่อยว่าง
  const placeholderCores = (
    await tx.coreAssignment.findMany({ where: { serviceLineItemId: { in: lineItemIds }, coreNumber: null }, select: { id: true } })
  ).map((x) => x.id);
  await tx.coreLossRecord.deleteMany({ where: { coreAssignmentId: { in: placeholderCores } } });
  await tx.coreAssignment.deleteMany({ where: { id: { in: placeholderCores } } });
  const released = await tx.coreAssignment.updateMany({
    where: { serviceLineItemId: { in: lineItemIds } },
    data: { serviceLineItemId: null, status: "FREE" },
  });

  await tx.routeCostShare.deleteMany({ where: { serviceLineItemId: { in: lineItemIds } } });
  await tx.siteEquipment.deleteMany({ where: { serviceLineItemId: { in: lineItemIds } } });

  // เอกสาร: ผล OTDR ที่อ้างเอกสารเหล่านี้ยังอยู่ แค่ตัดการอ้างอิง
  await tx.coreLossRecord.updateMany({ where: { documentId: { in: documentIds } }, data: { documentId: null } });
  await tx.document.deleteMany({ where: { id: { in: documentIds } } });

  await tx.ductBooking.deleteMany({ where: { id: { in: bookingIds } } });
  const subductIds = [...new Set(bookings.map((b) => b.subductId))];
  if (subductIds.length) {
    const stillBooked = new Set((await tx.ductBooking.findMany({ where: { subductId: { in: subductIds } }, select: { subductId: true } })).map((b) => b.subductId));
    const freed = subductIds.filter((id) => !stillBooked.has(id));
    if (freed.length) await tx.subDuct.updateMany({ where: { id: { in: freed } }, data: { status: "FREE" } });
  }

  await tx.revisionSharePartner.deleteMany({ where: { OR: [{ revisionId: { in: revisionIds } }, { customerId }] } });
  await tx.lineSharePartner.deleteMany({ where: { OR: [{ lineItemId: { in: lineItemIds } }, { customerId }] } });
  await tx.serviceLineItem.deleteMany({ where: { id: { in: lineItemIds } } });
  await tx.revisionPhase.deleteMany({ where: { id: { in: phaseIds } } });
  await tx.contractRevision.deleteMany({ where: { id: { in: revisionIds } } });
  await tx.contract.deleteMany({ where: { id: { in: contractIds } } });
  const contacts = await tx.customerContact.deleteMany({ where: { customerId } });
  await tx.customer.delete({ where: { id: customerId } });

  return {
    contracts: contractIds.length,
    revisions: revisionIds.length,
    lineItems: lineItemIds.length,
    coresReleased: released.count,
    ductBookings: bookingIds.length,
    documents: documentIds.length,
    contacts: contacts.count,
  };
}

export type SharedContract = { contractNo: string; companyName: string };

/**
 * สัญญาของคู่สัญญารายอื่นที่มีคู่สัญญานี้อยู่ในกลุ่ม "ใช้ร่วม" (RevisionSharePartner)
 * ใช้แสดงคำเตือนก่อนลบ — เมื่อลบ ชื่อจะหายจากกลุ่มใช้ร่วมของสัญญาเหล่านั้น (ไม่บล็อกการลบ)
 * ไม่ซ้ำสัญญา เรียงตามเลขสัญญา; ไม่นับสัญญาของตัวเอง
 */
export async function findSharedContracts(client: Pick<TX, "revisionSharePartner">, customerId: string): Promise<SharedContract[]> {
  const rows = await client.revisionSharePartner.findMany({
    where: { customerId, revision: { contract: { customerId: { not: customerId } } } },
    select: { revision: { select: { contract: { select: { contractNo: true, customer: { select: { companyName: true } } } } } } },
  });
  const byNo = new Map<string, SharedContract>();
  for (const r of rows) {
    const k = r.revision.contract;
    byNo.set(k.contractNo, { contractNo: k.contractNo, companyName: k.customer.companyName });
  }
  return [...byNo.values()].sort((a, b) => a.contractNo.localeCompare(b.contractNo, "th", { numeric: true }));
}
