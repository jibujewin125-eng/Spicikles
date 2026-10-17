import { describe, it, expect, vi, afterEach } from "vitest";

/**
 * Guards for the refresh path in `lib/api.ts`.
 *
 * These pin the behaviours that made signing out and signing in as a different
 * account unreliable:
 *
 *  - `/auth/refresh` rotates the refresh token and treats a reused token as
 *    theft, revoking every session on the account. So it must be called at most
 *    once per 401 burst, and never after a deliberate sign-out.
 *  - A 401 from an endpoint that establishes or ends a session is that
 *    endpoint's own answer. Refreshing there re-issues the session the user
 *    just discarded.
 */

type Call = { url: string; method: string };

function installFetch(handler: (url: string, init?: RequestInit) => Response | Promise<Response>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const u = typeof url === "string" ? url : url.toString();
      calls.push({ url: u, method: (init?.method as string) || "GET" });
      return handler(u, init);
    })
  );
  return calls;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const refreshCalls = (calls: Call[]) => calls.filter((c) => c.url.includes("/auth/refresh"));

/** Fresh module, so the sign-out latch starts cleared for every test. */
async function loadApi() {
  vi.resetModules();
  return import("@/lib/api");
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("refresh path", () => {
  it("refreshes once and retries when a normal endpoint 401s", async () => {
    const { api } = await loadApi();
    let refreshes = 0;
    let dataAttempts = 0;
    installFetch((url) => {
      if (url.includes("/auth/refresh")) {
        refreshes++;
        return json({ access_token: "new" });
      }
      dataAttempts++;
      return dataAttempts === 1 ? json({ detail: "expired" }, 401) : json({ rates: [1, 2] });
    });

    await expect(api.get("/rates/live")).resolves.toEqual({ rates: [1, 2] });
    expect(refreshes).toBe(1);
  });

  it("shares a single refresh between concurrent 401s", async () => {
    const { api } = await loadApi();
    let refreshes = 0;
    let dataAttempts = 0;
    installFetch((url) => {
      if (url.includes("/auth/refresh")) {
        refreshes++;
        return json({ access_token: "new" });
      }
      dataAttempts++;
      // The two first attempts fail; both retries succeed.
      return dataAttempts <= 2 ? json({ detail: "expired" }, 401) : json({ ok: true });
    });

    await Promise.all([api.get("/rates/live"), api.get("/admin/stats")]);

    // Two refreshes would present the same rotated token twice, which the
    // backend reads as theft and answers by revoking the whole session family.
    expect(refreshes).toBe(1);
  });

  it("makes exactly one attempt when the refresh itself fails", async () => {
    const { api } = await loadApi();
    let refreshes = 0;
    installFetch((url) => {
      if (url.includes("/auth/refresh")) {
        refreshes++;
        return json({ detail: "no" }, 401);
      }
      return json({ detail: "expired" }, 401);
    });

    await expect(api.get("/rates/live")).rejects.toThrow("SESSION_EXPIRED");
    expect(refreshes).toBe(1);
  });

  it("reports the endpoint's own message for a failed login", async () => {
    const { api } = await loadApi();
    const calls = installFetch((url) =>
      url.includes("/auth/refresh") ? json({ ok: true }) : json({ detail: "Invalid email or password" }, 401)
    );

    await expect(api.post("/auth/login", { email: "a@b.c" })).rejects.toThrow("Invalid email or password");
    expect(refreshCalls(calls)).toHaveLength(0);
  });
});

describe("sign-out latch", () => {
  it("never refreshes after an explicit sign-out", async () => {
    const { api, markSignedOut } = await loadApi();
    const calls = installFetch((url) =>
      url.includes("/auth/refresh") ? json({ access_token: "new" }) : json({ detail: "Not authenticated" }, 401)
    );

    markSignedOut();
    await expect(api.get("/notifications")).rejects.toThrow("Not authenticated");

    // Without the latch this 401 refreshes, and the refresh hands back the
    // session the user just ended.
    expect(refreshCalls(calls)).toHaveLength(0);
  });

  it("never refreshes a 401 from /auth/logout", async () => {
    const { api } = await loadApi();
    const calls = installFetch((url) =>
      url.includes("/auth/refresh") ? json({ access_token: "new" }) : json({ detail: "Not authenticated" }, 401)
    );

    await expect(api.post("/auth/logout")).rejects.toThrow();
    expect(refreshCalls(calls)).toHaveLength(0);
  });

  it("re-enables refresh once a new sign-in succeeds", async () => {
    const { api, markSignedOut, markSignedIn } = await loadApi();
    let refreshes = 0;
    let dataAttempts = 0;
    installFetch((url) => {
      if (url.includes("/auth/refresh")) {
        refreshes++;
        return json({ access_token: "new" });
      }
      dataAttempts++;
      return dataAttempts === 1 ? json({ detail: "expired" }, 401) : json({ ok: true });
    });

    markSignedOut();
    markSignedIn();
    await api.get("/rates/live");

    expect(refreshes).toBe(1);
  });

  it("does not report an expired session for a request made after sign-out", async () => {
    const { api, markSignedOut } = await loadApi();
    const errors: string[] = [];
    const listener = () => errors.push("auth-expired");
    window.addEventListener("auth-expired", listener);
    installFetch(() => json({ detail: "Not authenticated" }, 401));

    markSignedOut();
    // A deliberate sign-out is not an expired session, so nothing may redirect
    // the user to the login page from wherever they landed.
    await expect(api.get("/notifications")).rejects.toThrow("Not authenticated");

    window.removeEventListener("auth-expired", listener);
    expect(errors).toHaveLength(0);
  });
});
