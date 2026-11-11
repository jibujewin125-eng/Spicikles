/**
 * Render Free keep-alive pinger.
 *
 * Render spins a Free web service down after 15 minutes without inbound
 * traffic and needs roughly 25 seconds to wake it back up. While the instance
 * is asleep its edge answers 502/503 with a "loading page", which the
 * Cloudflare Worker proxy in front of the app passes straight through to the
 * browser — the app then looks broken to the user.
 *
 * This Worker runs on a Cloudflare cron trigger (always on, no server to
 * babysit) and pings the backend's /health endpoint every 10 minutes, which
 * is enough to keep the Render instance awake.
 *
 * It is deliberately cheap and idempotent: one GET, no state, no secrets.
 */

/** The backend origin to keep awake. */
const BACKEND_URL = "https://spicikles.onrender.com";

/**
 * Cron trigger: ping the backend so Render never spins it down.
 *
 * The first ping after a spin-down wakes the instance; the ping itself may
 * receive Render's 502 loading page while it boots. That still counts as
 * inbound traffic, which is exactly what resets the spin-down timer — so a
 * 502 here is expected and harmless.
 */
async function scheduled(event, env, ctx) {
  ctx.waitUntil(pingBackend());
}

/**
 * HTTP handler: lets the pinger be triggered manually and reports the last
 * known status, which makes troubleshooting a 502 straightforward.
 *
 * NOTE: this must not be named `fetch` — that would shadow the global
 * `fetch` used by pingBackend() and break every outbound request.
 */
async function handleFetch(request, env, ctx) {
  const url = new URL(request.url);

  // Manual trigger / health check of the pinger itself.
  if (url.pathname === "/ping") {
    const result = await pingBackend();
    return new Response(JSON.stringify(result), {
      status: result.ok ? 200 : 502,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(
    "Spicikles keep-alive pinger. GET /ping to check the backend now.",
    { status: 200, headers: { "Content-Type": "text/plain" } }
  );
}

/**
 * Ping the backend health endpoint.
 *
 * Never throws: a failed ping is reported, not raised, so one bad cycle
 * cannot make the cron run itself fail noisily.
 */
async function pingBackend() {
  const url = `${BACKEND_URL}/health`;
  const started = Date.now();

  try {
    const res = await fetch(url, {
      // A cold start can take ~25s, so allow generous time before giving up.
      signal: AbortSignal.timeout(60_000),
      headers: { "User-Agent": "spicikles-keepalive/1.0" },
    });

    return {
      ok: res.ok,
      status: res.status,
      url,
      durationMs: Date.now() - started,
      at: new Date().toISOString(),
    };
  } catch (err) {
    return {
      ok: false,
      status: 0,
      url,
      error: err instanceof Error ? err.message : String(err),
      durationMs: Date.now() - started,
      at: new Date().toISOString(),
    };
  }
}

export default {
  fetch: handleFetch,
  scheduled,
};
