import { describe, expect, it } from "vitest";
import { validateUpload } from "./upload";

describe("validateUpload", () => {
  it("รับ PDF", () => {
    expect(validateUpload({ name: "a.pdf", type: "application/pdf", size: 10 })).toEqual({ ok: true, ext: "pdf" });
  });
  it("ไฟล์ว่าง", () => {
    expect(validateUpload({ name: "a.pdf", type: "application/pdf", size: 0 })).toEqual({ ok: false, message: "ไฟล์ว่างเปล่า" });
  });
  it("ไฟล์ใหญ่เกิน 25 MB", () => {
    expect(validateUpload({ name: "a.pdf", type: "application/pdf", size: 25 * 1024 * 1024 + 1 })).toEqual({ ok: false, message: "ไฟล์ใหญ่เกิน 25 MB" });
  });
  it("ชนิดไฟล์ไม่รองรับ", () => {
    expect(validateUpload({ name: "a.zip", type: "application/zip", size: 10 })).toEqual({ ok: false, message: "รองรับเฉพาะไฟล์ PDF, JPG, PNG" });
  });
  it("ชื่อไฟล์มี ../ ไม่กระทบ (ไม่ใช้ชื่อสร้าง key)", () => {
    expect(validateUpload({ name: "../../x.pdf", type: "application/pdf", size: 10 })).toEqual({ ok: true, ext: "pdf" });
  });
});
