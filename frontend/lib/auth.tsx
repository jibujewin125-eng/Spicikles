"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { api } from "./api";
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
  register: (email: string, password: string, registerRole: string, name?: string, confirmPassword?: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  role: Role;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  authStatus: "loading",
  login: async () => { return {} as User; },
  login2FA: async () => { return {} as User; },
  register: async () => {},
  logout: () => {},
  refreshUser: async () => {},
  role: "public",
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authStatus, setAuthStatus] = useState<AuthStatus>("loading");
  const router = useNavigationRouter();

  const fetchUser = useCallback(async () => {
    try {
      const u = await api.get<User>("/auth/me");
      setUser(u);
      setAuthStatus("authenticated");
    } catch {
      setUser(null);
      setAuthStatus("unauthenticated");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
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

  const login = async (email: string, password: string) => {
    const res = await api.post<{ access_token?: string; refresh_token?: string; requires_2fa?: boolean }>(
      "/auth/login",
      { email, password }
    );
    // F-27: honor the 2FA handshake — never store a pending token as a session.
    if ((res as any).requires_2fa) {
      const err: any = new Error("Two-factor authentication required");
      err.code = "REQUIRES_2FA";
      err.tempToken = (res as any).access_token;
      throw err;
    }
    const u = await api.get<User>("/auth/me");
    setUser(u);
    setAuthStatus("authenticated");
    return u;
  };

  const login2FA = async (tempToken: string, code: string) => {
    await api.post<{ access_token: string; refresh_token: string }>(
      "/auth/login/2fa",
      { temp_token: tempToken, code }
    );
    const u = await api.get<User>("/auth/me");
    setUser(u);
    setAuthStatus("authenticated");
    return u;
  };

  const register = async (email: string, password: string, registerRole: string, name?: string, confirmPassword?: string) => {
    await api.post("/auth/register", { name, email, password, confirm_password: confirmPassword || password, role: registerRole });
  };

  const logout = async () => {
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
      user, loading, authStatus, login, login2FA, register, logout, refreshUser, role,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
