import { describe, expect, it } from "vitest";
import { deviceSummary } from "@/components/bandwidth/point-list";

describe("deviceSummary", () => {
  it("นับตามชนิดอุปกรณ์", () => {
    expect(deviceSummary([{ kind: "ROUTER" }, { kind: "ACCESS_SWITCH" }, { kind: "ACCESS_SWITCH" }])).toBe("Router 1 · Access Switch 2");
    expect(deviceSummary([{ kind: "ROUTER" }])).toBe("Router 1");
    expect(deviceSummary([])).toBe("");
  });
});
