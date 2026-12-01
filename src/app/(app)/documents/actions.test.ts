import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
const auditedTransaction = vi.fn();
const put = vi.fn();
vi.mock("@/lib/auth", () => ({ getCurrentUser: () => getCurrentUser() }));
vi.mock("@/lib/audit", () => ({ auditedTransaction: (...a: unknown[]) => auditedTransaction(...a) }));
vi.mock("@/lib/files/storage", () => ({ getStorage: () => ({ put, delete: vi.fn() }), newFileKey: (e: string) => `k.${e}` }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));

import { deleteLibraryDoc, renameLibraryDoc, uploadLibraryDoc } from "./actions";

const as = (role: string) => getCurrentUser.mockResolvedValue({ id: "u1", role, unit: "KBT" });
const pdf = () => new File([new Uint8Array([1, 2, 3])], "ข้อเสนอ.pdf", { type: "application/pdf" });
const form = (o: Record<string, string | File>) => Object.entries(o).reduce((fd, [k, v]) => (fd.set(k, v), fd), new FormData());

describe("server actions ของหน้าเอกสาร ปฏิเสธ role ที่ไม่ใช่ กบท. ฝั่งเซิร์ฟเวอร์", () => {
  beforeEach(() => {
    getCurrentUser.mockReset();
    auditedTransaction.mockReset();
    put.mockReset();
  });

  for (const role of ["TECH", "EXEC"]) {
    it(`${role}: อัปโหลด/เปลี่ยนชื่อ/ลบ ไม่ทำอะไรเลย`, async () => {
      as(role);
      const r = [
        await uploadLibraryDoc({}, form({ file: pdf(), title: "x" })),
        await renameLibraryDoc("d1", {}, form({ title: "ใหม่" })),
        await deleteLibraryDoc("d1"),
      ];
      for (const s of r) expect(s.message).toMatch(/เฉพาะ กบท\./);
      expect(put).not.toHaveBeenCalled();
      expect(auditedTransaction).not.toHaveBeenCalled();
    });
  }

  it("กบท.: อัปโหลดไม่เลือกไฟล์/ไฟล์ผิดชนิด → error ไม่เก็บไฟล์", async () => {
    as("KBT");
    expect((await uploadLibraryDoc({}, form({ title: "x" }))).errors?.file).toBeTruthy();
    const exe = new File([new Uint8Array([1])], "a.exe", { type: "application/x-msdownload" });
    expect((await uploadLibraryDoc({}, form({ file: exe }))).errors?.file).toMatch(/PDF/);
    expect(put).not.toHaveBeenCalled();
  });

  it("กบท.: เปลี่ยนชื่อเป็นค่าว่าง → error ก่อนเข้า transaction", async () => {
    as("KBT");
    expect((await renameLibraryDoc("d1", {}, form({ title: "  " }))).errors?.title).toBeTruthy();
    expect(auditedTransaction).not.toHaveBeenCalled();
  });

  it("กบท.: อัปโหลดสำเร็จ → เก็บไฟล์ + transaction พร้อม actor", async () => {
    as("KBT");
    auditedTransaction.mockResolvedValue({ id: "d1" });
    expect(await uploadLibraryDoc({}, form({ file: pdf(), title: "ข้อเสนอเช่า" }))).toEqual({ ok: true });
    expect(put).toHaveBeenCalledOnce();
    expect(auditedTransaction.mock.calls[0][0]).toMatchObject({ actor: "u1", role: "KBT" });
  });
});
