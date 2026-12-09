// รันเทสต์ทั้งชุดบน PostgreSQL ชั่วคราวใน Docker (ไม่แตะ dev DB):  npm run test:docker [-- <vitest args>]
// db-test อยู่ใน RAM port 5433 → migrate deploy → seed → vitest → ลบทิ้งเสมอ
import { spawnSync } from "node:child_process";

const env = { ...process.env, DATABASE_URL: "postgresql://fiberdata:fiberdata@localhost:5433/fiberdata_test?schema=public" };
const run = (cmd, args, e = env) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env: e, shell: process.platform === "win32" });
  if (r.status !== 0) throw Object.assign(new Error(`${cmd} ${args.join(" ")} → exit ${r.status}`), { code: r.status ?? 1 });
};
let code = 0;
try {
  run("docker", ["compose", "--profile", "test", "up", "-d", "--wait", "db-test"], process.env);
  run("npx", ["prisma", "migrate", "deploy"]);
  run("npx", ["prisma", "db", "seed"]);
  run("npx", ["vitest", "run", ...process.argv.slice(2)]);
} catch (e) {
  console.error(e.message);
  code = e.code ?? 1;
} finally {
  spawnSync("docker", ["compose", "--profile", "test", "rm", "-sfv", "db-test"], { stdio: "inherit" });
}
process.exit(code);
