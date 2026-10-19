import { describe, it, expect } from "vitest";

import { authRoutes, landingRoutes, stripLocale } from "@/lib/localePath";

describe("stripLocale", () => {
  it("strips a real locale prefix", () => {
    expect(stripLocale("/en/dashboard")).toBe("/dashboard");
    expect(stripLocale("/en/admin/support")).toBe("/admin/support");
  });

  it("keeps locale-less URLs as they arrive", () => {
    expect(stripLocale("/")).toBe("/");
    expect(stripLocale("/dashboard")).toBe("/dashboard");
    expect(stripLocale("/login")).toBe("/login");
    expect(stripLocale("/rates")).toBe("/rates");
  });

  it("never treats a short first segment as a locale", () => {
    expect(stripLocale("/admin/support")).toBe("/admin/support");
    expect(stripLocale("/admin/users")).toBe("/admin/users");
    expect(stripLocale("/rates/chart")).toBe("/rates/chart");
    expect(stripLocale("/chat/abc-123")).toBe("/chat/abc-123");
  });

  it("preserves deeper paths", () => {
    expect(stripLocale("/en/marketplace/item/9")).toBe("/marketplace/item/9");
    expect(stripLocale("/marketplace/item/9")).toBe("/marketplace/item/9");
  });
});

describe("route classes", () => {
  it("classifies landing and auth routes after locale stripping", () => {
    for (const route of landingRoutes) {
      expect(landingRoutes).toContain(stripLocale(route));
    }
    for (const route of authRoutes) {
      expect(authRoutes).toContain(stripLocale(route));
    }
    expect(landingRoutes).not.toContain("/admin/support");
    expect(authRoutes).not.toContain("/admin/support");
  });
});
