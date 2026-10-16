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

// --- Refresh deduplication ---
let refreshing: Promise<boolean> | null = null;
let authExpiredDispatched = false;

async function refreshAccessToken(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    if (res.ok) {
      // F-03: backend Set-Cookie (HttpOnly) is applied by the browser.
      // Never mirror tokens into document.cookie here.
      authExpiredDispatched = false;
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function dispatchAuthExpired() {
  if (!authExpiredDispatched) {
    authExpiredDispatched = true;
    window.dispatchEvent(new CustomEvent("auth-expired"));
  }
}

// --- Core fetch ---
async function apiFetch<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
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
    throw new Error("BACKEND_OFFLINE");
  }

  let res: Response;
  try {
    res = await fetch(`${API_URL}${endpoint}`, {
      ...fetchOpts,
      headers,
      credentials: "include",
    });
  } catch (fetchErr) {
    // An aborted request is the caller cancelling, not the backend going away.
    // Marking it offline here would wrongly short-circuit later requests.
    if (fetchErr instanceof DOMException && fetchErr.name === "AbortError") {
      throw fetchErr;
    }
    backendOnline = false;
    lastCheck = Date.now();
    throw new Error("BACKEND_OFFLINE");
  }

  if (res.ok) {
    backendOnline = true;
  }

  const isAuthEndpoint = endpoint === "/auth/login" || endpoint === "/auth/register";
  if (res.status === 401 && !isAuthEndpoint) {
    if (!refreshing) {
      refreshing = refreshAccessToken().finally(() => { refreshing = null; });
    }
    const refreshed = await refreshing;
    if (refreshed) {
      const retryRes = await fetch(`${API_URL}${endpoint}`, {
        ...fetchOpts,
        headers,
        credentials: "include",
      });
      if (retryRes.ok) {
        return retryRes.json();
      }
    }

    if (!refreshed) {
      if (!refreshing) {
        refreshing = new Promise<boolean>(async (resolve) => {
          await new Promise(r => setTimeout(r, 500));
          const result = await refreshAccessToken();
          refreshing = null;
          resolve(result);
        });
      }
      const retryRefreshed = await refreshing;
      if (retryRefreshed) {
        const retryRes2 = await fetch(`${API_URL}${endpoint}`, {
          ...fetchOpts,
          headers,
          credentials: "include",
        });
        if (retryRes2.ok) {
          return retryRes2.json();
        }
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

    if (res.status === 429) {
      const retryAfter = res.headers.get("Retry-After");
      (err as any).retryAfter = retryAfter ? parseInt(retryAfter, 10) : 60;
      (err as any).code = "RATE_LIMITED";
    } else if (res.status === 403) {
      (err as any).code = "FORBIDDEN";
    }

    throw err;
  }

  return res.json();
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
