import { describe, expect, it } from "vitest";
import { guessKind } from "./attachments";

describe("guessKind", () => {
  it("ชื่อไฟล์บอกประเภท", () => {
    expect(guessKind("บ.5_2569 ผนวก 3.pdf", false, "CONTRACT")).toEqual({ kind: "ANNEX", annexNo: "3" });
    expect(guessKind("Annex-2 rates.pdf", true, "CONTRACT")).toEqual({ kind: "ANNEX", annexNo: "2" });
    expect(guessKind("ผนวกท้ายสัญญา.pdf", false, "CONTRACT")).toEqual({ kind: "ANNEX", annexNo: "1" });
    expect(guessKind("e-LG ธนาคาร.pdf", false, "CONTRACT")).toEqual({ kind: "E_LG", annexNo: "" });
    expect(guessKind("ผล OTDR งวด 2.pdf", false, "CONTRACT")).toEqual({ kind: "OTDR_RESULT", annexNo: "" });
    expect(guessKind("หนังสือขอเปลี่ยนแปลง.pdf", false, "CONTRACT")).toEqual({ kind: "LETTER", annexNo: "" });
  });
  it("ชื่อไม่บอก: ไฟล์แรกใช้ค่าตั้งต้น, ไฟล์ถัดไปเป็นอื่น ๆ", () => {
    expect(guessKind("บ.5_2569 สุริยาพัฒน์.pdf", true, "CONTRACT")).toEqual({ kind: "CONTRACT", annexNo: "" });
    expect(guessKind("scan001.pdf", true, "LETTER")).toEqual({ kind: "LETTER", annexNo: "" });
    expect(guessKind("scan002.pdf", false, "CONTRACT")).toEqual({ kind: "OTHER", annexNo: "" });
  });
});
