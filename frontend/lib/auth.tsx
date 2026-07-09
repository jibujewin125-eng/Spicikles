"use client";

import { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { api } from "./api";
import { useRouter } from "next/navigation";

export type Role = "public" | "farmer" | "trader" | "admin";

interface User {
  id: string;
  name?: string;
  email: string;
  role: Role;
  tier: "free" | "premium";
  tokens_remaining: number;
  created_at: string;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (email: string, password: string, registerRole: string, name?: string) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  role: Role;
  tokens: number;
  useToken: () => boolean;
  upgradeModalOpen: boolean;
  setUpgradeModalOpen: (open: boolean) => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  login: async () => { return {} as User; },
  register: async () => {},
  logout: () => {},
  refreshUser: async () => {},
  role: "public",
  tokens: 0,
  useToken: () => false,
  upgradeModalOpen: false,
  setUpgradeModalOpen: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [tokens, setTokens] = useState(0);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const router = useRouter();

  const fetchUser = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/me", { credentials: "include" });
      if (!res.ok) throw new Error("Not authenticated");
      const u: User = await res.json();
      setUser(u);
      setTokens(u.tokens_remaining);
    } catch {
      setUser(null);
      setTokens(0);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  const login = async (email: string, password: string) => {
    const res = await api.post<{ access_token: string; refresh_token: string }>(
      "/auth/login",
      { email, password }
    );
    const u = await api.get<User>("/auth/me");
    setUser(u);
    setTokens(u.tokens_remaining);
    return u;
  };

  const register = async (email: string, password: string, registerRole: string, name?: string) => {
    await api.post("/auth/register", { name, email, password, role: registerRole });
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } catch {}
    setUser(null);
    setTokens(0);
    router.push("/");
  };

  const refreshUser = async () => {
    await fetchUser();
  };

  const useToken = () => {
    if (tokens > 0) {
      setTokens(t => t - 1);
      return true;
    } else {
      setUpgradeModalOpen(true);
      return false;
    }
  };

  const role = user?.role || "public";

  return (
    <AuthContext.Provider value={{ 
      user, loading, login, register, logout, refreshUser,
      role, tokens, useToken, upgradeModalOpen, setUpgradeModalOpen
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);