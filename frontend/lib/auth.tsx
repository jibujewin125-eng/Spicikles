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

  const setCookie = (name: string, value: string, maxAge: number) => {
    const secure = window.location.protocol === "https:";
    document.cookie = `${name}=${value}; path=/; samesite=lax; secure=${secure}; max-age=${maxAge}`;
  };

  const clearAuthCookies = () => {
    document.cookie = "access_token=; path=/; max-age=0";
    document.cookie = "refresh_token=; path=/; max-age=0";
  };

  const login = async (email: string, password: string) => {
    const res = await api.post<{ access_token: string; refresh_token: string }>(
      "/auth/login",
      { email, password }
    );
    setCookie("access_token", res.access_token, 15 * 60);
    setCookie("refresh_token", res.refresh_token, 7 * 24 * 60 * 60);
    const u = await api.get<User>("/auth/me");
    setUser(u);
    setAuthStatus("authenticated");
    return u;
  };

  const login2FA = async (tempToken: string, code: string) => {
    const res = await api.post<{ access_token: string; refresh_token: string }>(
      "/auth/login/2fa",
      { temp_token: tempToken, code }
    );
    setCookie("access_token", res.access_token, 15 * 60);
    setCookie("refresh_token", res.refresh_token, 7 * 24 * 60 * 60);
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
