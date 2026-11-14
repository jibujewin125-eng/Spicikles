"use client";

import { createContext, useContext, useState, useEffect, useRef, ReactNode, useCallback } from "react";
import { api, markSignedIn, markSignedOut } from "./api";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";

export type Role = "public" | "farmer" | "trader" | "admin";
export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

export interface User {
  id: string;
  name?: string;
  email: string;
  role: Role;
  avatar_url?: string | null;
  created_at: string;
  /**
   * Administrative role and the permissions it carries.
   *
   * Present only for accounts holding an assignment. Used to gate navigation and
   * controls in the admin console — presentation only. Every administrative
   * endpoint re-checks the permission server side, so a client that ignored
   * these fields would still be refused.
   */
  admin_role?: string | null;
  admin_permissions?: string[];
  two_factor_enabled?: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  authStatus: AuthStatus;
  login: (email: string, password: string) => Promise<User>;
  login2FA: (tempToken: string, code: string) => Promise<User>;
  loginRecovery: (email: string, code: string) => Promise<User>;
  register: (email: string, password: string, registerRole: string, name?: string, confirmPassword?: string) => Promise<void>;
  logout: () => Promise<void>;
  expireSession: () => void;
  refreshUser: () => Promise<void>;
  role: Role;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  authStatus: "loading",
  login: async () => { return {} as User; },
  login2FA: async () => { return {} as User; },
  loginRecovery: async () => { return {} as User; },
  register: async () => {},
  logout: async () => {},
  expireSession: () => {},
  refreshUser: async () => {},
  role: "public",
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>("loading");
  const router = useNavigationRouter();

  /**
   * Bumped whenever the session is deliberately replaced or ended.
   *
   * `/auth/me` is asynchronous, so a response can land after the user has
   * already moved on — a sign-out, or a sign-in as a different account. Such a
   * response describes a session that no longer exists; applying it puts the
   * previous account back on screen.
   */
  const sessionEpoch = useRef(0);

  const fetchUser = useCallback(async () => {
    const epoch = sessionEpoch.current;
    try {
      const u = await api.get<User>("/auth/me");
      if (epoch !== sessionEpoch.current) return;
      setUser(u);
      setAuthStatus("authenticated");
    } catch {
      if (epoch !== sessionEpoch.current) return;
      setUser(null);
      setAuthStatus("unauthenticated");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // The session is read once, on mount. The read is started from the
    // effect's own async body rather than straight from the effect body:
    // a state update made synchronously by an effect forces React into a
    // second render pass before the browser paints.
    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      await fetchUser();
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchUser]);

  // F-03: auth cookies are HttpOnly and set by the backend. Frontend
  // JavaScript MUST NOT rewrite access_token/refresh_token via
  // document.cookie — doing so replaces the HttpOnly record with a
  // script-readable one and defeats XSS protection.

  const clearAuthCookies = () => {
    // HttpOnly cookies cannot be cleared from JS; ask the server to clear.
    // Kept as a no-op fallback for any legacy non-HttpOnly record.
    try {
      document.cookie = "access_token=; path=/; max-age=0";
      document.cookie = "refresh_token=; path=/; max-age=0";
    } catch {}
  };

  /**
   * Adopt the session the backend has just created.
   *
   * This is the only place that may put a user into the provider after a
   * sign-in, and it is what clears the latch a previous sign-out set. The epoch
   * bump retires any `/auth/me` already in flight: it was issued for the
   * session that existed *before* this sign-in.
   */
  const adoptSession = useCallback(async () => {
    sessionEpoch.current += 1;
    markSignedIn();
    const u = await api.get<User>("/auth/me");
    setUser(u);
    setAuthStatus("authenticated");
    setLoading(false);
    return u;
  }, []);

  const login = async (email: string, password: string) => {
    const res = await api.post<{ access_token?: string; refresh_token?: string; requires_2fa?: boolean }>(
      "/auth/login",
      { email, password }
    );
    // F-27: honor the 2FA handshake — never store a pending token as a session.
    if (res.requires_2fa) {
      const err: any = new Error("Two-factor authentication required");
      err.code = "REQUIRES_2FA";
      err.tempToken = res.access_token;
      throw err;
    }
    return adoptSession();
  };

  const login2FA = async (tempToken: string, code: string) => {
    await api.post<{ access_token: string; refresh_token: string }>(
      "/auth/login/2fa",
      { temp_token: tempToken, code }
    );
    return adoptSession();
  };

  /** Completes the admin-issued backup-code path offered on the login screen. */
  const loginRecovery = async (email: string, code: string) => {
    await api.post<{ access_token: string; refresh_token: string }>(
      "/auth/2fa/recovery-verify",
      { email, code }
    );
    return adoptSession();
  };

  const register = async (email: string, password: string, registerRole: string, name?: string, confirmPassword?: string) => {
    await api.post("/auth/register", { name, email, password, confirm_password: confirmPassword || password, role: registerRole });
  };

  /**
   * The session died and could not be refreshed.
   *
   * Latches the sign-out so the requests still in flight behind it do not each
   * attempt a refresh, and drops the user so no guard keeps rendering a console
   * it can no longer load.
   */
  const expireSession = useCallback(() => {
    sessionEpoch.current += 1;
    markSignedOut();
    setUser(null);
    setAuthStatus("unauthenticated");
    setLoading(false);
  }, []);

  const logout = async () => {
    // Latched *before* the request goes out: the logout call itself, and
    // everything still in flight behind it, must not be able to refresh the
    // session back to life.
    sessionEpoch.current += 1;
    markSignedOut();
    try {
      await api.post("/auth/logout");
    } catch {}
    clearAuthCookies();
    setUser(null);
    setAuthStatus("unauthenticated");
    router.push("/");
  };

  const refreshUser = async () => {
    await fetchUser();
  };

  const role = user?.role || "public";

  return (
    <AuthContext.Provider value={{
      user, loading, authStatus, login, login2FA, loginRecovery, register, logout, expireSession, refreshUser, role,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
