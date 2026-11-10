import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

export type StoredFile = { data: Uint8Array; mimeType: string };

export interface FileStorage {
  put(key: string, data: Uint8Array, mimeType: string): Promise<void>;
  get(key: string): Promise<StoredFile | null>;
  /** ขนาดและชนิดไฟล์โดยไม่อ่านเนื้อไฟล์ — ใช้เช็กว่าไฟล์มีอยู่ (HEAD, ตรวจไฟล์แนบก่อนบันทึก) */
  stat(key: string): Promise<{ size: number; mimeType: string } | null>;
  delete(key: string): Promise<void>;
  list(): Promise<{ key: string; modifiedAt: Date }[]>;
}

const SAFE_KEY = /^[a-z0-9/._-]+$/;
const MIME_SUFFIX = ".mime";

/** ตรวจ key ก่อนแตะระบบไฟล์ — กัน path traversal */
export function assertSafeKey(key: string): void {
  if (
    typeof key !== "string" ||
    key.length === 0 ||
    key.startsWith("/") ||
    key.includes("\\") ||
    !SAFE_KEY.test(key) ||
    key.split("/").some((seg) => seg === ".." || seg === "." || seg === "") ||
    key.endsWith(MIME_SUFFIX)
  ) {
    throw new Error("Unsafe file key");
  }
}

export function newFileKey(ext: string): string {
  const safeExt = ext.toLowerCase().replace(/[^a-z0-9]/g, "");
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${yyyy}/${mm}/${randomUUID()}.${safeExt}`;
}

function isNotFound(e: unknown): boolean {
  return (e as NodeJS.ErrnoException)?.code === "ENOENT";
}

export function localFileStorage(rootDir: string): FileStorage {
  const resolve = (key: string) => {
    assertSafeKey(key);
    const full = path.resolve(rootDir, key);
    if (!full.startsWith(path.resolve(rootDir) + path.sep)) {
      throw new Error("Unsafe file key");
    }
    return full;
  };

  async function walk(dir: string, prefix: string, out: { key: string; modifiedAt: Date }[]) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch (e) {
      if (isNotFound(e)) return;
      throw e;
    }
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        await walk(path.join(dir, entry.name), rel, out);
      } else if (!entry.name.endsWith(MIME_SUFFIX)) {
        const st = await stat(path.join(dir, entry.name));
        out.push({ key: rel, modifiedAt: st.mtime });
      }
    }
  }

  async function readMime(full: string) {
    try {
      return (await readFile(full + MIME_SUFFIX, "utf8")).trim() || "application/octet-stream";
    } catch (e) {
      if (isNotFound(e)) return "application/octet-stream";
      throw e;
    }
  }

  return {
    async put(key, data, mimeType) {
      const full = resolve(key);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, data);
      await writeFile(full + MIME_SUFFIX, mimeType, "utf8");
    },
    async get(key) {
      const full = resolve(key);
      try {
        const data = await readFile(full);
        return { data: new Uint8Array(data), mimeType: await readMime(full) };
      } catch (e) {
        if (isNotFound(e)) return null;
        throw e;
      }
    },
    async stat(key) {
      const full = resolve(key);
      try {
        const st = await stat(full);
        if (!st.isFile()) return null;
        return { size: st.size, mimeType: await readMime(full) };
      } catch (e) {
        if (isNotFound(e)) return null;
        throw e;
      }
    },
    async delete(key) {
      const full = resolve(key);
      for (const f of [full, full + MIME_SUFFIX]) {
        try {
          await unlink(f);
        } catch (e) {
          if (!isNotFound(e)) throw e;
        }
      }
    },
    async list() {
      const out: { key: string; modifiedAt: Date }[] = [];
      await walk(path.resolve(rootDir), "", out);
      return out;
    },
  };
}

export function getStorage(): FileStorage {
  return localFileStorage(
    process.env.FILE_STORAGE_DIR ?? path.join(process.cwd(), "storage", "files"),
  );
}

/** RFC 5987 — รองรับชื่อไฟล์ภาษาไทย */
export function contentDisposition(fileName: string, download: boolean): string {
  const type = download ? "attachment" : "inline";
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\%]/g, "_");
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
