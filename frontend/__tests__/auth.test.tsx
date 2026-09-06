import { describe, it, expect } from "vitest";

describe("auth module", () => {
  it("exports AuthProvider as function", async () => {
    const mod = await import("@/lib/auth");
    expect(typeof mod.AuthProvider).toBe("function");
  });

  it("exports useAuth as function", async () => {
    const mod = await import("@/lib/auth");
    expect(typeof mod.useAuth).toBe("function");
  });
});
