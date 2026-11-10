import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // integration test ใช้ฐานข้อมูลร่วมกันและนับจำนวนแถว audit — รันทีละไฟล์กันนับเพี้ยน
    fileParallelism: false,
  },
});
