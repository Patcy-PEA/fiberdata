import { describe, expect, it } from "vitest";
import { bandwidthRouteKey, findBandwidthRoute } from "./route-key";

describe("bandwidthRouteKey", () => {
  it("A→B เท่ากับ B→A และไม่สนช่องว่าง/ตัวพิมพ์", () => {
    expect(bandwidthRouteKey("สถานี ก", "สถานี ข")).toBe(bandwidthRouteKey(" สถานี  ข", "สถานี ก "));
    expect(bandwidthRouteKey("Site A", "Site B")).toBe(bandwidthRouteKey("site b", " SITE a"));
  });

  it("จุดเดียวไม่ชนกับเส้นทางที่มีปลายทาง", () => {
    expect(bandwidthRouteKey("ก", null)).not.toBe(bandwidthRouteKey("ก", "ข"));
    expect(bandwidthRouteKey("ก", "")).toBe(bandwidthRouteKey("ก", null));
    expect(bandwidthRouteKey("ก", "  ")).toBe(bandwidthRouteKey(" ก", null));
  });
});

describe("findBandwidthRoute", () => {
  const routes = [
    { id: "p", origin: "จุด ก", destination: null },
    { id: "r", origin: "จุด ก", destination: "จุด ข" },
  ];

  it("หาเจอทั้งสองทิศ และคืน null เมื่อไม่มี", () => {
    expect(findBandwidthRoute(routes, " จุด ก ", null)?.id).toBe("p");
    expect(findBandwidthRoute(routes, "จุด ก", "จุด ข")?.id).toBe("r");
    expect(findBandwidthRoute(routes, "จุด ข", "จุด ก")?.id).toBe("r");
    expect(findBandwidthRoute(routes, "จุด ค", null)).toBeNull();
    expect(findBandwidthRoute(routes, "จุด ก", "จุด ค")).toBeNull();
  });
});
