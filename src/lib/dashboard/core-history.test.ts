import { describe, expect, it } from "vitest";
import { describeAudit } from "./audit-text";

const route = new Map([["c1", { coreNumber: 3, nodeA: "A", nodeB: "B" }]]);
const base = { entity: "CoreAssignment", entityId: "c1", field: null, oldValue: null, actor: "demo-kbt", role: "KBT" };

describe("ประวัติ core — ระบุสถานะ เลข core และเส้นทาง", () => {
  it("เพิ่มสถานะ core 1 แกน → มีสถานะ เลข core และชื่อเส้นทาง", () => {
    const t = describeAudit({ ...base, newValue: { segmentId: "s1", coreNumber: 3, status: "RESERVED" } }, undefined, route);
    expect(t.what).toContain("core 3 เส้นทาง A – B");
    expect(t.what).toContain("สถานะ");
  });

  it("core หลายแกนที่กำหนดพร้อมกัน → รวมเป็นรายการเดียวพร้อมเลขทุกแกน", () => {
    const t = describeAudit({ ...base, newValue: { segmentId: "s1", coreNumber: 3, status: "RESERVED" } }, undefined, route, { count: 4, cores: [1, 2, 3, 4] });
    expect(t.what).toContain("4 core (1, 2, 3, 4) เส้นทาง A – B");
  });

  it("core ที่ยังไม่ระบุเลข → บอกจำนวนและเส้นทาง ไม่แสดง null", () => {
    const pending = new Map([["c2", { coreNumber: null, nodeA: "A", nodeB: "B" }]]);
    const one = describeAudit({ ...base, entityId: "c2", newValue: { segmentId: "s1", coreNumber: null, status: "FAULTY" } }, undefined, pending);
    expect(one.what).toContain("core ที่ยังไม่ระบุเลข เส้นทาง A – B");
    const many = describeAudit({ ...base, entityId: "c2", newValue: { segmentId: "s1", coreNumber: null, status: "FAULTY" } }, undefined, pending, { count: 3, cores: [] });
    expect(many.what).toContain("3 core ที่ยังไม่ระบุเลข เส้นทาง A – B");
    expect(many.what).not.toContain("null");
  });
});
