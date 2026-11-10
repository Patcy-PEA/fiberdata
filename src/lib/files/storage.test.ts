import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { contentDisposition, localFileStorage, newFileKey } from "./storage";

let root: string;
beforeEach(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), "fiber-files-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("localFileStorage", () => {
  it("round trip", async () => {
    const s = localFileStorage(root);
    const key = "2026/11/abc-123.pdf";
    await s.put(key, new Uint8Array([1, 2, 3]), "application/pdf");
    const got = await s.get(key);
    expect(got).not.toBeNull();
    expect(Array.from(got!.data)).toEqual([1, 2, 3]);
    expect(got!.mimeType).toBe("application/pdf");
    expect((await s.list()).map((f) => f.key)).toContain(key);
    expect(await s.stat(key)).toEqual({ size: 3, mimeType: "application/pdf" });
    await s.delete(key);
    expect(await s.get(key)).toBeNull();
    expect(await s.stat(key)).toBeNull();
    await expect(s.stat("../x.pdf")).rejects.toThrow();
    expect((await s.list()).map((f) => f.key)).not.toContain(key);
  });

  it("storage rejects unsafe keys", async () => {
    const s = localFileStorage(root);
    const b = new Uint8Array([1]);
    await expect(s.put("../x.pdf", b, "application/pdf")).rejects.toThrow();
    await expect(s.put("/etc/x", b, "application/pdf")).rejects.toThrow();
    await expect(s.put("a\\b.pdf", b, "application/pdf")).rejects.toThrow();
    await expect(s.get("2026/11/../../x")).rejects.toThrow();
  });
});

describe("newFileKey", () => {
  it("has year/month/id.ext shape", () => {
    expect(newFileKey("pdf")).toMatch(/^\d{4}\/\d{2}\/[a-z0-9-]+\.pdf$/);
  });
});

describe("contentDisposition", () => {
  it("encodes Thai names per RFC 5987", () => {
    const v = contentDisposition("สัญญา บ.2-2569.pdf", true);
    expect(v.startsWith("attachment;")).toBe(true);
    expect(v).toContain("filename*=UTF-8''%E0%B8%AA");
    expect(contentDisposition("a.pdf", false).startsWith("inline;")).toBe(true);
  });
});
