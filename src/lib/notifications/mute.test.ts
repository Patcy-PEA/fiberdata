import { describe, expect, it } from "vitest";
import { dropMuted, muteKey } from "./mute";

const d = (recipientUnit: "KBT" | "KBK", type: string, extra = {}) => ({ recipientUnit, type, payload: { text: "x", ...extra } }) as Parameters<typeof dropMuted>[0][number];

describe("dropMuted", () => {
  it("ไม่มีหมวดปิดรับ → ผ่านทั้งหมด", () => {
    const xs = [d("KBT", "OTDR_DUE")];
    expect(dropMuted(xs, new Set())).toBe(xs);
  });
  it("ตัดเฉพาะหมวด+หน่วยงานที่ปิดรับ", () => {
    const xs = [d("KBT", "OTDR_DUE"), d("KBT", "ASSET_CHANGED"), d("KBK", "OTDR_DUE")];
    expect(dropMuted(xs, new Set([muteKey("KBT", "DUE")]))).toEqual([xs[1], xs[2]]);
  });
  it("หมวดขึ้นกับ todo: กบข. ปิด 'รอยืนยัน' แล้วการจองที่ไม่ต้องยืนยันยังผ่าน", () => {
    const todo = d("KBK", "RESERVATION_CREATED", { todo: true });
    const info = d("KBK", "RESERVATION_CREATED", { todo: false });
    expect(dropMuted([todo, info], new Set([muteKey("KBK", "TO_CONFIRM")]))).toEqual([info]);
  });
});
