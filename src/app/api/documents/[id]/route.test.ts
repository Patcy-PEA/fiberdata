import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const findUnique = vi.fn();
vi.mock("@/lib/db", () => ({ db: { document: { findUnique: (...a: unknown[]) => findUnique(...a) } } }));

const dir = mkdtempSync(path.join(tmpdir(), "fiber-doc-route-"));
process.env.FILE_STORAGE_DIR = dir;

import { newFileKey } from "@/lib/files/storage";
import { GET, HEAD } from "./route";

const ctx = { params: Promise.resolve({ id: "doc1" }) };
const req = () => new Request("http://localhost/api/documents/doc1");

describe("/api/documents/[id] 404", () => {
  beforeEach(() => findUnique.mockReset());
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it("ไม่มีแถวเอกสาร → 404 ไม่พบเอกสาร", async () => {
    findUnique.mockResolvedValue(null);
    const res = await GET(req(), ctx);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: "ไม่พบเอกสาร" });
  });

  it("มีแถวแต่ไฟล์หายจากที่เก็บ → 404 ไม่พบไฟล์", async () => {
    findUnique.mockResolvedValue({ id: "doc1", fileKey: newFileKey("pdf"), fileName: "a.pdf" });
    const res = await GET(req(), ctx);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ message: "ไม่พบไฟล์" });
  });

  it("HEAD → 404 ไม่มี body", async () => {
    findUnique.mockResolvedValue({ id: "doc1", fileKey: newFileKey("pdf"), fileName: "a.pdf" });
    const res = await HEAD(req(), ctx);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("");
  });
});
