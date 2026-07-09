const API_URL = "/api";

interface FetchOptions extends RequestInit {
  token?: string;
}

// Track refresh state to avoid thundering herd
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

async function apiFetch<T>(endpoint: string, options: FetchOptions = {}): Promise<T> {
  const { token, ...fetchOpts } = options;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(fetchOpts.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_URL}${endpoint}`, {
    ...fetchOpts,
    headers,
    credentials: "include",
  });

  // Token expired — attempt refresh
  // Skip refresh for login/register endpoints (401 means wrong credentials, not expired session)
  const isAuthEndpoint = endpoint === "/auth/login" || endpoint === "/auth/register";
  if (res.status === 401 && !isAuthEndpoint) {
    // Deduplicate concurrent refresh attempts
    if (!refreshing) {
      refreshing = refreshAccessToken().finally(() => { refreshing = null; });
    }
    const refreshed = await refreshing;
    if (refreshed) {
      // Retry original request with fresh cookie
      const retryRes = await fetch(`${API_URL}${endpoint}`, {
        ...fetchOpts,
        headers,
        credentials: "include",
      });
      if (retryRes.ok) {
        return retryRes.json();
      }
    }
    // Refresh failed — user must log in again
    window.dispatchEvent(new CustomEvent("auth-expired"));
    throw new Error("SESSION_EXPIRED");
  }

  if (res.status === 402) {
    const detail = await res.json();
    const event = new CustomEvent("upgrade-required", {
      detail: { feature: detail.feature || "unknown" },
    });
    window.dispatchEvent(event);
    throw new Error("UPGRADE_REQUIRED");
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