const norm = (s: string) => s.trim().replace(/\s+/g, " ");

/**
 * core ที่ใบจอง/ใบพบใช้งานถืออยู่เป็นของคู่สัญญาของรายการนี้หรือไม่
 * shortcut: จับคู่ด้วยชื่อหน่วยงานตรงกับชื่อบริษัท (เหมือนคำเตือนเดิมใน AssignForm) ไม่ใช่รหัสคู่สัญญา —
 * อัปเกรดเป็นรหัสเมื่อ CoreReservation มี customerId
 */
export const isOwnHold = (cell: { reservation: { orgName: string } | null }, companyName: string): boolean =>
  !!cell.reservation && norm(cell.reservation.orgName) === norm(companyName);
