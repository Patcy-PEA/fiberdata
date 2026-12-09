// ทดสอบว่าไฟล์ dump กู้คืนได้จริง: สร้าง PostgreSQL ชั่วคราวใน Docker → restore → นับแถว → ลบทิ้ง
//   npm run db:restore-check [ไฟล์.sql]   (ไม่ใส่ = ไฟล์ล่าสุดใน backups/)
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

const root = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const latest = existsSync(join(root, "backups")) ? readdirSync(join(root, "backups")).filter((f) => f.endsWith(".sql")).sort().at(-1) : null;
const file = process.argv[2] ? resolve(process.argv[2]) : latest && join(root, "backups", latest);
if (!file || !existsSync(file)) throw new Error("ไม่พบไฟล์ dump — รัน npm run db:export ก่อน");

const name = `fiberdata-restore-check-${process.pid}`;
const sh = (args, opts = {}) => spawnSync("docker", args, { encoding: "utf8", ...opts });
const psql = (extra, opts = {}) => sh(["exec", ...(opts.input ? ["-i"] : []), name, "psql", "-U", "fiberdata", "-d", "restore", "-v", "ON_ERROR_STOP=1", ...extra], opts);

try {
  const up = sh(["run", "-d", "--rm", "--name", name, "-e", "POSTGRES_USER=fiberdata", "-e", "POSTGRES_PASSWORD=x", "-e", "POSTGRES_DB=restore", "postgres:18"]);
  if (up.status !== 0) throw new Error(`เริ่ม container ไม่ได้ (ต้องติดตั้ง/เปิด Docker): ${up.stderr}`);
  for (let i = 0; ; i++) { // รอจน init เสร็จ (postgres เริ่ม 2 รอบ — เช็กด้วยการ query จริง)
    if (psql(["-c", "select 1"]).status === 0) break;
    if (i > 60) throw new Error("PostgreSQL ใน container ไม่พร้อม");
    spawnSync(process.execPath, ["-e", "setTimeout(()=>{},1000)"]);
  }
  const rs = psql([], { input: readFileSync(file) });
  if (rs.status !== 0) throw new Error(`restore ล้มเหลว:\n${rs.stderr}`);
  const q = (t) => psql(["-tA", "-c", `select count(*) from "${t}"`]).stdout.trim();
  const counts = Object.fromEntries(["Customer", "Contract", "Region", "Province"].map((t) => [t, Number(q(t))]));
  console.log("restore สำเร็จ:", file, counts);
  if (!counts.Customer || !counts.Contract) throw new Error("restore ได้แต่ตาราง Customer/Contract ว่าง");
} finally {
  sh(["rm", "-f", name]);
}
