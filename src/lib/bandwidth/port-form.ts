/**
 * สัญญาเริ่มต้นในฟอร์ม port ของหน้าเส้นทาง — แก้ไข: ใช้สัญญาเดิมของ port เฉพาะเมื่อยังอยู่ในรายการสัญญาที่ใช้เส้นทางนี้
 * (สัญญายกเลิก/ฉบับล่าสุดเลิกใช้เส้นทางแล้ว = ไม่อยู่ในรายการ → "" ให้ฟอร์มตกไปที่ กฟภ./อื่น ๆ และแสดงช่องผู้ใช้งาน); เพิ่มใหม่: มีสัญญาเดียวเลือกให้
 */
export function initialContractId(port: { contractId: string | null } | null, contracts: { id: string }[]): string {
  if (port) return port.contractId && contracts.some((k) => k.id === port.contractId) ? port.contractId : "";
  return contracts.length === 1 ? contracts[0].id : "";
}
