import { describe, expect, it } from "vitest";
import { parseRoute } from "./validate";

const src = (o: Record<string, string>) => ({ get: (k: string) => o[k] });
const ok = { origin: "จุดทดสอบ (ตัวอย่าง)", destination: "", distanceKm: "0.05", mainDucts: "2" };

describe("parseRoute", () => {
  it("ปลายทางว่าง = จุดเดียว (null)", () => {
    expect(parseRoute(src(ok))).toMatchObject({ ok: true, data: { destination: null, distanceKm: "0.05", mainDucts: 2 } });
  });
  it("ปลายทางเป็นช่องว่างล้วนก็เป็นจุดเดียว", () => {
    expect(parseRoute(src({ ...ok, destination: "   " }))).toMatchObject({ ok: true, data: { destination: null } });
  });
  it("ปลายทางเท่าต้นทาง (ต่างแค่ช่องว่าง/ตัวพิมพ์) → error", () => {
    expect(parseRoute(src({ ...ok, origin: "Abc  D", destination: "abc d" }))).toMatchObject({ ok: false, errors: { destination: expect.any(String) } });
  });
  it("ต้นทางบังคับ และยาวไม่เกิน 200", () => {
    expect(parseRoute(src({ ...ok, origin: " " }))).toMatchObject({ ok: false, errors: { origin: expect.any(String) } });
    expect(parseRoute(src({ ...ok, origin: "ก".repeat(201) }))).toMatchObject({ ok: false, errors: { origin: expect.any(String) } });
  });
  it("จำนวนท่อใหญ่ต้องเป็น 1 หรือ 2", () => {
    for (const v of ["3", "0", "", "1.5"]) expect(parseRoute(src({ ...ok, mainDucts: v }))).toMatchObject({ ok: false, errors: { mainDucts: expect.any(String) } });
  });
  it("ระยะทางทศนิยมเกิน 3 ตำแหน่ง/ติดลบ/ว่าง → error", () => {
    for (const v of ["0.0001", "-1", "", "abc"]) expect(parseRoute(src({ ...ok, distanceKm: v }))).toMatchObject({ ok: false, errors: { distanceKm: expect.any(String) } });
    expect(parseRoute(src({ ...ok, distanceKm: "1,234.5" }))).toMatchObject({ ok: true, data: { distanceKm: "1234.5" } });
  });
});
