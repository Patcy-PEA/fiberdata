import { describe, expect, it } from "vitest";
import { reservationStatusText } from "./labels";

const r = (status: "OPEN" | "CONFIRMED" | "LINKED" | "CANCELLED", orgKind: "INTERNAL" | "EXTERNAL", observed = false) => ({ status, orgKind, observed });

describe("reservationStatusText", () => {
  it("ภายนอกที่ยืนยันแล้ว: ใบพบใช้งานอยู่แล้ว ≠ ใบจอง", () => {
    expect(reservationStatusText(r("CONFIRMED", "EXTERNAL", true))).toBe("ใช้อยู่แล้ว · รอผูกสัญญา");
    expect(reservationStatusText(r("CONFIRMED", "EXTERNAL", false))).toBe("ยืนยันแล้ว · รอผูกสัญญา");
  });
  it("สถานะอื่นใช้ป้ายพื้นฐาน", () => {
    expect(reservationStatusText(r("OPEN", "EXTERNAL"))).toBe("รอเชื่อมต่อใช้งาน");
    expect(reservationStatusText(r("CONFIRMED", "INTERNAL"))).toBe("ยืนยันแล้ว");
    expect(reservationStatusText(r("LINKED", "EXTERNAL", true))).toBe("ผูกสัญญาแล้ว");
    expect(reservationStatusText(r("CANCELLED", "EXTERNAL"))).toBe("ยกเลิก");
  });
});
