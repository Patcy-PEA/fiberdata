import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: {} }));

const { reservationDetail } = await import("./load");
const seg = { nodeA: "สถานี A", nodeB: "สถานี B" };

describe("reservationDetail — เส้นทางและเลข core/port ของใบจอง", () => {
  it("รวมเลข core ต่อเส้นทาง เรียงจากน้อยไปมาก และนับที่ยังไม่ระบุเลข", () => {
    const r = { cores: [{ coreNumber: 3, segment: seg }, { coreNumber: 1, segment: seg }, { coreNumber: null, segment: seg }], ports: [] };
    expect(reservationDetail(r)).toBe("สถานี A → สถานี B core 1, 3 + รอระบุเลข 1");
  });
  it("หลายเส้นทาง + port ของอุปกรณ์", () => {
    const r = {
      cores: [{ coreNumber: 2, segment: seg }, { coreNumber: 5, segment: { nodeA: "C", nodeB: "D" } }],
      ports: [{ portNo: 7, device: { name: "Router 1", site: { name: "สถานี A" } } }],
    };
    expect(reservationDetail(r)).toBe("สถานี A → สถานี B core 2 · C → D core 5 · Router 1 · สถานี A port 7");
  });
  it("ไม่มี core/port = ไม่แสดง", () => {
    expect(reservationDetail({ cores: [], ports: [] })).toBeUndefined();
  });
});
