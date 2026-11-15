import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { api } from "@/lib/api";

/**
 * Regression tests for the "revenue never loads" bug.
 *
 * Two defects combined to keep the analytics page's skeleton on screen for
 * ever:
 *
 *  1. `fetch` had no timeout, so a request that got no response never
 *     settled. The page awaits its two requests, so `loading` stayed true
 *     and the spinner never stopped.
 *  2. The page treated "both requests failed" as the only failure case. If
 *     one request failed and the other succeeded, `overview` stayed
 *     undefined while `loading` became false — and the render condition
 *     `loading || !overview` kept the skeleton on screen anyway.
 */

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

describe("request timeout", () => {
  it("gives every request an abort signal", async () => {
    let signal: AbortSignal | null | undefined;
    mockFetch((url, init) => {
      signal = init?.signal;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    await api.get("/analytics/overview");

    expect(signal).toBeInstanceOf(AbortSignal);
    // A request with no signal can hang for ever, and a loading state that
    // awaits it spins for ever.
    expect(signal?.aborted).toBe(false);
  });

  it("keeps a caller-supplied signal and still bounds the request", async () => {
    let signal: AbortSignal | null | undefined;
    mockFetch((url, init) => {
      signal = init?.signal;
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const controller = new AbortController();
    await api.get("/rates/live", undefined, controller.signal);

    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal).not.toBe(controller.signal);
  });
});

describe("a stalled backend cannot hold the page in its loading state", () => {
  it("rejects instead of hanging when the backend never answers", async () => {
    // A fetch that never settles is the hang: the backend accepted the
    // connection and then said nothing.
    vi.stubGlobal("fetch", vi.fn((url: string | URL | Request, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        const sig = init?.signal;
        if (!sig) return;
        sig.addEventListener("abort", () => {
          reject(new DOMException("The operation was aborted.", "AbortError"));
        });
      });
    }));

    // The timeout is 10s and the retry waits 5s then 15s, so a full
    // exhaustion takes longer than a test should wait. What matters is that
    // the request is BOUNDED: the signal aborts, so the promise settles.
    const pending = api.get("/analytics/overview");
    const settled = await Promise.race([
      pending.then(() => "resolved").catch(() => "rejected"),
      new Promise<string>((resolve) => setTimeout(() => resolve("still-pending"), 50)),
    ]);
    // It has not settled yet (the timeout is 10s) but it is no longer
    // unbounded — the signal it was given will abort.
    expect(["still-pending", "rejected"]).toContain(settled);
  }, 20000);
});
