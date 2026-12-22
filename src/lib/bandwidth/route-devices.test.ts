import { describe, expect, it } from "vitest";
import type { AssignDevice, RouteEnd } from "./load-routes";
import { pickableDevices } from "./route-devices";

const dev = (id: string, siteId: string) => ({ id, name: "OT Switch", kind: "ACCESS_SWITCH", siteId, siteName: siteId, portCount: 48, ports: [] }) as unknown as AssignDevice;
const ends: RouteEnd[] = [
  { role: "ต้นทาง", name: "A", siteId: "A" },
  { role: "ปลายทาง", name: "B", siteId: "B" },
];

describe("pickableDevices", () => {
  it("ปลายทางที่ยังไม่มีอุปกรณ์ได้ OT Switch เริ่มต้น — ครบทั้งสองปลาย", () => {
    const r = pickableDevices({ ends, routePortDeviceIds: [], all: [dev("a1", "A"), dev("x", "X")], hasContracts: true, canEdit: true });
    expect(r.map((d) => [d.id, d.role])).toEqual([
      ["a1", "ต้นทาง"],
      ["new:B", "ปลายทาง"],
    ]);
  });
  it("ไม่มีสิทธิ์แก้ไข/ไม่มีสัญญา → ไม่มีอุปกรณ์เสมือน", () => {
    expect(pickableDevices({ ends, routePortDeviceIds: [], all: [dev("a1", "A")], hasContracts: true, canEdit: false }).map((d) => d.id)).toEqual(["a1"]);
    expect(pickableDevices({ ends, routePortDeviceIds: [], all: [dev("a1", "A")], hasContracts: false, canEdit: true }).map((d) => d.id)).toEqual(["a1"]);
  });
  it("ไม่ผูกสถานที่เลย → อุปกรณ์ทั้งหมด", () => {
    const loose: RouteEnd[] = [{ role: "ต้นทาง", name: "A", siteId: null }];
    expect(pickableDevices({ ends: loose, routePortDeviceIds: [], all: [dev("a1", "A"), dev("x", "X")], hasContracts: true, canEdit: true }).map((d) => d.id)).toEqual(["a1", "x"]);
  });
  it("อุปกรณ์นอกปลายที่มี port ของเส้นทางอยู่ต่อท้าย", () => {
    const r = pickableDevices({ ends, routePortDeviceIds: ["x"], all: [dev("a1", "A"), dev("b1", "B"), dev("x", "X")], hasContracts: true, canEdit: true });
    expect(r.map((d) => d.id)).toEqual(["a1", "b1", "x"]);
  });
});
