const API_URL = "/api";

interface FetchOptions extends RequestInit {
  token?: string;
}

// --- Backend health tracking ---
let backendOnline = true;
let lastCheck = 0;
const CHECK_INTERVAL = 30_000;

async function probeBackend(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/health`, {
      method: "GET",
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Render's free tier spins down idle web services after ~15 minutes; a cold
// start takes ~20-25s and the Cloudflare Worker proxy can time out mid-way,
// surfacing as a 502/BACKEND_OFFLINE. Retry once after a short wait so the
// app self-heals instead of showing a hard error to the user.
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * How long a single request may take before it is abandoned.
 *
 * Without a bound, a request that gets no response never settles: the caller
 * awaits it forever, and a loading state that awaits the caller spins
 * forever. Ten seconds is long enough for a healthy answer (these endpoints
 * answer in well under a second) and short enough that a stalled connection
 * becomes a visible failure the UI can render.
 */
const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Combine a caller-supplied abort signal with the request timeout.
 *
 * A caller that passes its own signal (to cancel on unmount) must still get
 * the timeout, or its request can still hang for ever.
 */
function withTimeout(callerSignal?: AbortSignal | null): AbortSignal {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  if (!callerSignal) return timeout;
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([callerSignal, timeout]);
  }
  return callerSignal;
}

const RETRIABLE_STATUS = new Set([502, 503, 504]);
const isRetriableError = (err: unknown): boolean => {
  if (err instanceof Error && err.message === "BACKEND_OFFLINE") return true;
  const status = (err as { status?: number })?.status;
  return typeof status === "number" && RETRIABLE_STATUS.has(status);
};

// --- Refresh single-flight ---
let refreshing: Promise<boolean> | null = null;
let refreshAbort: AbortController | null = null;
let authExpiredDispatched = false;

/**
 * True from the moment a sign-out begins until the next sign-in.
 *
 * A 401 that arrives just after a sign-out must never be answered with a
 * refresh: the refresh hands back the session the user just discarded and
 * quietly restores the previous account. This latch is the only thing that
 * distinguishes "your session expired" from "you chose to leave".
 */
let signedOut = false;

/** Called by the auth provider the moment a sign-out begins. */
export function markSignedOut() {
  signedOut = true;
  // A deliberate sign-out is not an expired session, so the session-expired
  // redirect must not fire for the requests still in flight behind it.
  authExpiredDispatched = true;
  refreshAbort?.abort();
  refreshAbort = null;
  refreshing = null;
}

/** Called by the auth provider once a new session is established. */
export function markSignedIn() {
  signedOut = false;
  authExpiredDispatched = false;
}

/**
 * Endpoints that establish or end a session.
 *
 * A 401 from one of these is the endpoint's own answer, not a stale access
 * token, so the refresh-and-retry path must never run for them. `/auth/logout`
 * is the one that matters most: refreshing there re-issues the session the user
 * just ended and skips the server's cookie clearing entirely.
 *
 * `/auth/me` is deliberately absent — restoring a returning visitor from a
 * still-valid refresh token is exactly what the refresh path is for.
 */
const SESSION_ENDPOINTS = new Set([
  "/auth/register",
  "/auth/login",
  "/auth/login/2fa",
  "/auth/2fa/recovery-request",
  "/auth/2fa/recovery-verify",
  // Password-reset requests are unauthenticated by design. A 401 here must
  // never trigger the refresh path (which would dispatch auth-expired).
  "/auth/forgot-password",
  "/auth/reset-password",
  "/auth/logout",
  "/auth/refresh",
  // The help widget's thread unlock: anonymous, pre-session, and 401 is the
  // standard "could not verify" answer for it (same for unknown email, no 2FA
  // and a wrong code — the endpoint is deliberately not an oracle). A refresh
  // here would also dispatch a global auth-expired for someone who may have
  // no session at all.
  "/help/threads/unlock",
]);

async function refreshAccessToken(): Promise<boolean> {
  const controller = new AbortController();
  refreshAbort = controller;
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      signal: controller.signal,
    });
    // A refresh that lands after a sign-out belongs to the session that ended.
    if (signedOut) return false;
    if (res.ok) {
      // F-03: backend Set-Cookie (HttpOnly) is applied by the browser.
      // Never mirror tokens into document.cookie here.
      authExpiredDispatched = false;
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    if (refreshAbort === controller) refreshAbort = null;
  }
}

/**
 * Refresh at most once at a time.
 *
 * `/auth/refresh` rotates the refresh token and treats a second presentation of
 * the same token as theft, revoking every session on the account. Callers must
 * therefore share one in-flight attempt rather than each start their own.
 */
function startRefresh(): Promise<boolean> {
  if (!refreshing) {
    refreshing = refreshAccessToken().finally(() => { refreshing = null; });
  }
  return refreshing;
}

function dispatchAuthExpired() {
  if (!authExpiredDispatched) {
    authExpiredDispatched = true;
    window.dispatchEvent(new CustomEvent("auth-expired"));
  }
}

// --- Core fetch (single attempt, no retry) ---
async function apiFetchOnce<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const { token, ...fetchOpts } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(fetchOpts.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const now = Date.now();
  if (!backendOnline && endpoint !== "/health" && now - lastCheck < CHECK_INTERVAL) {
    const offline = new Error("BACKEND_OFFLINE") as Error & { code?: string };
    offline.code = "BACKEND_OFFLINE";
    throw offline;
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${endpoint}`, {
      ...fetchOpts,
      headers,
      credentials: "include",
      // A request that never gets a response would hang forever: the caller
      // waits on the promise, and a loading state that waits on the caller
      // spins for as long as the user watches. The timeout turns "hangs
      // forever" into a bounded failure the caller can render.
      signal: withTimeout(fetchOpts.signal),
    });
  } catch (fetchErr) {
    // An aborted request is the caller cancelling, not the backend going away.
    // Marking it offline here would wrongly short-circuit later requests.
    if (fetchErr instanceof DOMException && fetchErr.name === "AbortError") {
      throw fetchErr;
    }
    backendOnline = false;
    lastCheck = Date.now();
    const offline = new Error("BACKEND_OFFLINE") as Error & { code?: string };
    offline.code = "BACKEND_OFFLINE";
    throw offline;
  }

  if (res.ok) {
    backendOnline = true;
  }

  // A 401 from a session endpoint, or any 401 after an explicit sign-out, is
  // final. Refreshing here would only re-issue a session we already know is
  // over, so fall through to the normal error path and report what the
  // endpoint actually said.
  if (res.status === 401 && !signedOut && !SESSION_ENDPOINTS.has(endpoint)) {
    const refreshed = await startRefresh();
    if (refreshed) {
      const retryRes = await fetch(`${API_URL}${endpoint}`, {
        ...fetchOpts,
        headers,
        credentials: "include",
        // Keep the same bounded request guarantee on the retry.
        signal: withTimeout(fetchOpts.signal),
      });
      if (retryRes.ok) {
        return retryRes.json();
      }
    }

    dispatchAuthExpired();
    throw new Error("SESSION_EXPIRED");
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: "Request failed" }));
    const message = error.detail?.detail || error.detail || `HTTP ${res.status}`;
    const err = new Error(typeof message === "string" ? message : JSON.stringify(message));
    (err as any).status = res.status;
    // Auth errors carry a stable machine code inside detail (for example
    // INVALID_OR_EXPIRED_TOKEN). Preserve it so pages can render the right
    // state without parsing human-readable text.
    const detailCode = error?.detail?.code;
    if (typeof detailCode === "string") (err as any).code = detailCode;

    if (res.status === 429) {
      const retryAfter = res.headers.get("Retry-After");
      (err as any).retryAfter = retryAfter ? parseInt(retryAfter, 10) : 60;
      if (!detailCode) (err as any).code = "RATE_LIMITED";
    } else if (res.status === 403) {
      if (!detailCode) (err as any).code = "FORBIDDEN";
    }

    throw err;
  }

  return res.json();
}

/**
 * Core fetch with automatic retries for Render free-tier cold starts.
 *
 * Render spins a free web service down after 15 minutes of idle traffic and
 * takes ~25 seconds to wake it back up. During that window the edge answers
 * 502/503 (or the request fails outright), which the Worker proxy passes
 * straight through to the browser. Retrying with a growing wait covers the
 * whole spin-up window so the app self-heals instead of showing a hard error.
 */
const RETRY_DELAYS_MS = [5000, 15000];

// A lost response to a state-changing, single-use request must not be
// replayed: the token may already have been consumed on the first attempt.
const NO_RETRY_ENDPOINTS = new Set(["/auth/reset-password"]);

async function apiFetch<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      return await apiFetchOnce(endpoint, options);
    } catch (err) {
      lastErr = err;
      // Only transient gateway/connectivity failures are worth retrying; a
      // 401/403/404 is a real answer from the backend and must surface.
      if (
        attempt < RETRY_DELAYS_MS.length &&
        !NO_RETRY_ENDPOINTS.has(endpoint) &&
        isRetriableError(err)
      ) {
        // The offline short-circuit in apiFetchOnce would otherwise reject the
        // retry before it ever reaches the network. A retry is a deliberate
        // second attempt, so clear the cooldown and let it through.
        backendOnline = true;
        lastCheck = 0;
        await sleep(RETRY_DELAYS_MS[attempt]);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export const api = {
  get: <T>(endpoint: string, token?: string, signal?: AbortSignal) =>
    apiFetch<T>(endpoint, { method: "GET", token, signal }),

  post: <T>(endpoint: string, body?: unknown, token?: string) =>
    apiFetch<T>(endpoint, { method: "POST", body: body ? JSON.stringify(body) : undefined, token }),

  put: <T>(endpoint: string, body: unknown, token?: string) =>
    apiFetch<T>(endpoint, { method: "PUT", body: JSON.stringify(body), token }),

  patch: <T>(endpoint: string, body?: unknown, token?: string) =>
    apiFetch<T>(endpoint, { method: "PATCH", body: body ? JSON.stringify(body) : undefined, token }),

  delete: <T>(endpoint: string, token?: string) =>
    apiFetch<T>(endpoint, { method: "DELETE", token }),
};

export function isOfflineError(err: unknown): boolean {
  return err instanceof Error && err.message === "BACKEND_OFFLINE";
}

/**
 * The server's answer, in a form a person can act on.
 *
 * The API answers with three different shapes for `detail`: a plain
 * string (the global handler), an object with `detail` and `code` (the
 * upload routes), or a list (a 422 validation error). Anything that is
 * not JSON at all - a proxy error page, a gateway timeout - has no
 * message, and only the status is left to report.
 *
 * This lives here rather than in each caller because the multipart
 * requests cannot use `api` (it only sends JSON) and so have to read
 * the response themselves.
 */
export function describeApiFailure(
  body: unknown,
  status: number,
  fallback = "Request failed"
): string {
  if (body && typeof body === "object") {
    const detail = (body as { detail?: unknown }).detail;
    if (typeof detail === "string" && detail.trim()) return detail;
    if (detail && typeof detail === "object" && !Array.isArray(detail)) {
      const inner = (detail as { detail?: unknown; code?: unknown });
      if (typeof inner.detail === "string" && inner.detail.trim()) return inner.detail;
      if (typeof inner.code === "string" && inner.code.trim()) return inner.code;
    }
    if (Array.isArray(detail) && detail.length) {
      return detail
        .map((d) => (d && typeof d === "object" ? String((d as { msg?: unknown }).msg ?? "") : ""))
        .filter(Boolean)
        .join("; ");
    }
  }
  if (typeof body === "string") {
    const text = body.trim();
    // A proxy error page is not a message - the status is the useful part.
    if (text && !text.startsWith("<")) return text.slice(0, 200);
  }
  return `${fallback} (HTTP ${status})`;
}
