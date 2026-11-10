import { beforeEach, describe, expect, it, vi } from "vitest";

const getCurrentUser = vi.fn();
vi.mock("@/lib/auth", () => ({ getCurrentUser: () => getCurrentUser() }));

import { requireKbt } from "./guard";

const user = (role: string) => ({ id: "demo-kbt", displayName: "x", unitName: "x", initials: "x", role, unit: "KBT" });

describe("requireKbt (upload actions reject non-KBT)", () => {
  beforeEach(() => getCurrentUser.mockReset());

  it("TECH → null", async () => {
    getCurrentUser.mockResolvedValue(user("TECH"));
    expect(await requireKbt()).toBeNull();
  });
  it("EXEC → null", async () => {
    getCurrentUser.mockResolvedValue(user("EXEC"));
    expect(await requireKbt()).toBeNull();
  });
  it("KBT → actor", async () => {
    getCurrentUser.mockResolvedValue(user("KBT"));
    expect(await requireKbt("แนบเอกสาร")).toEqual({ actor: "demo-kbt", role: "KBT", unit: "KBT", reason: "แนบเอกสาร" });
  });
});
