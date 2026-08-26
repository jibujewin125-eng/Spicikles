const API_URL = "/api";

interface FetchOptions extends RequestInit {
  token?: string;
}

// --- Backend health tracking ---
// Tracks whether the backend is reachable. When offline, requests fail fast
// instead of hammering the proxy and flooding the terminal with ECONNREFUSED.
let backendOnline = true;
let lastCheck = 0;
const CHECK_INTERVAL = 30_000; // re-probe backend every 30s when offline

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

async function refreshAccessToken(): Promise<boolean> {
  try {
    const res = await fetch(`${API_URL}/auth/refresh`, {
      method: "POST",
      credentials: "include",
    });
    return res.ok;
  } catch {
    return false;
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

  // Fast-fail when backend is known offline (unless this IS the health check)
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
    // Network error — backend unreachable
    backendOnline = false;
    lastCheck = Date.now();
    throw new Error("BACKEND_OFFLINE");
  }

  // Success — mark backend as online
  if (res.ok) {
    backendOnline = true;
  }

  // Token expired — attempt refresh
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
    window.dispatchEvent(new CustomEvent("auth-expired"));
    throw new Error("SESSION_EXPIRED");
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: "Request failed" }));
    const message = error.detail?.detail || error.detail || `HTTP ${res.status}`;
    throw new Error(typeof message === "string" ? message : JSON.stringify(message));
  }

  return res.json();
}

export const api = {
  get: <T>(endpoint: string, token?: string) =>
    apiFetch<T>(endpoint, { method: "GET", token }),

  post: <T>(endpoint: string, body?: unknown, token?: string) =>
    apiFetch<T>(endpoint, { method: "POST", body: body ? JSON.stringify(body) : undefined, token }),

  put: <T>(endpoint: string, body: unknown, token?: string) =>
    apiFetch<T>(endpoint, { method: "PUT", body: JSON.stringify(body), token }),

  patch: <T>(endpoint: string, body?: unknown, token?: string) =>
    apiFetch<T>(endpoint, { method: "PATCH", body: body ? JSON.stringify(body) : undefined, token }),

  delete: <T>(endpoint: string, token?: string) =>
    apiFetch<T>(endpoint, { method: "DELETE", token }),
};

/** Check if error is from backend being offline */
export function isOfflineError(err: unknown): boolean {
  return err instanceof Error && err.message === "BACKEND_OFFLINE";
}