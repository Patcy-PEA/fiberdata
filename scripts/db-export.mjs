// Export ฐานข้อมูลใน DATABASE_URL (.env) เป็นไฟล์ SQL — ใช้ได้ทั้ง Windows / Linux / macOS
//   npm run db:export   → backups/fiberdata-<วันที่>-<migration ล่าสุด>.sql
// ใช้ pg_dump ในเครื่อง; ถ้าไม่มีใช้ Docker (image postgres:18) แทน
// ไฟล์ dump มีข้อมูลลูกค้าจริง ห้าม commit ลง branch ที่ push GitHub (public) — ดู CLAUDE.md
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const envLine = existsSync(join(root, ".env")) && readFileSync(join(root, ".env"), "utf8").split(/\r?\n/).find((l) => /^\s*DATABASE_URL\s*=/.test(l));
const raw = process.env.DATABASE_URL ?? envLine?.replace(/^\s*DATABASE_URL\s*=\s*/, "").trim().replace(/^["']|["']$/g, "");
if (!raw) throw new Error("ไม่พบ DATABASE_URL (env หรือ .env)");
const u = new URL(raw);
const db = { host: u.hostname, port: u.port || "5432", user: decodeURIComponent(u.username), pass: decodeURIComponent(u.password), name: u.pathname.slice(1) };

const mig = readdirSync(join(root, "prisma/migrations"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort().at(-1);
mkdirSync(join(root, "backups"), { recursive: true });
const out = join(root, "backups", `fiberdata-${new Date().toISOString().slice(0, 10)}-${mig}.sql`);

const args = ["-h", db.host, "-p", db.port, "-U", db.user, "-d", db.name, "--no-owner", "--no-privileges", "--encoding=UTF8", "-f"];
const env = { ...process.env, PGPASSWORD: db.pass };
const run = (cmd, a) => spawnSync(cmd, a, { env, stdio: "inherit" });
const has = (cmd) => spawnSync(cmd, ["--version"], { stdio: "ignore" }).status === 0;
const winPg = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, "Programs/pgsql/bin/pg_dump.exe");
const local = has("pg_dump") ? "pg_dump" : winPg && existsSync(winPg) ? winPg : null;

let r;
if (local) r = run(local, [...args, out]);
else if (has("docker")) {
  // ไม่มี pg_dump: dump ผ่าน container แล้วเขียนไฟล์ในโฟลเดอร์ backups (mount เข้าไป)
  const host = ["localhost", "127.0.0.1"].includes(db.host) ? "host.docker.internal" : db.host;
  const a = [...args]; a[1] = host;
  r = run("docker", ["run", "--rm", "--add-host=host.docker.internal:host-gateway", "-e", "PGPASSWORD", "-v", `${join(root, "backups")}:/out`, "postgres:18", "pg_dump", ...a, `/out/${out.split(/[\\/]/).pop()}`]);
} else throw new Error("ไม่พบทั้ง pg_dump และ docker — ติดตั้งอย่างใดอย่างหนึ่งก่อน");
if (r.status !== 0) throw new Error(`export ล้มเหลว (exit ${r.status})`);
console.log(`${out}  ${Math.round(statSync(out).size / 1024).toLocaleString()} KB  migration ${mig}`);
