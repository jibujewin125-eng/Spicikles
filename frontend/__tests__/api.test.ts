import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { api, isOfflineError } from "@/lib/api";

const API_URL = "/api";

function mockFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = typeof url === "string" ? url : url.toString();
    return handler(u, init);
  }));
}

beforeEach(() => {
  document.cookie.split(";").forEach(c => {
    document.cookie = c.trim().split("=")[0] + "=; path=/; max-age=0";
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("api.get", () => {
  it("sends GET with correct headers", async () => {
    mockFetch((url, init) => {
      expect(url).toContain("/api/rates/live");
      expect(init?.method).toBe("GET");
      return new Response(JSON.stringify({ rates: [] }), { status: 200 });
    });
    const data = await api.get("/rates/live");
    expect(data).toEqual({ rates: [] });
  });

  it("includes Authorization header when token provided", async () => {
    mockFetch((url, init) => {
      const headers = init?.headers as Record<string, string>;
      expect(headers?.["Authorization"]).toBe("Bearer test123");
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    await api.get("/auth/me", "test123");
  });
});

describe("api.post", () => {
  it("sends POST with JSON body", async () => {
    mockFetch((url, init) => {
      expect(init?.method).toBe("POST");
      expect(init?.body).toBe(JSON.stringify({ email: "a@b.com" }));
      return new Response(JSON.stringify({ user_id: "1" }), { status: 200 });
    });
    const data = await api.post("/auth/register", { email: "a@b.com" });
    expect(data).toEqual({ user_id: "1" });
  });
});

describe("isOfflineError", () => {
  it("returns true for BACKEND_OFFLINE error", () => {
    expect(isOfflineError(new Error("BACKEND_OFFLINE"))).toBe(true);
  });
  it("returns false for other errors", () => {
    expect(isOfflineError(new Error("Something else"))).toBe(false);
    expect(isOfflineError("not an error")).toBe(false);
  });
});
