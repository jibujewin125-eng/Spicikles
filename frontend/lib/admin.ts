import { api } from "./api";

export interface RecentUser {
  id: string;
  name: string;
  email: string;
  role: "farmer" | "trader" | "admin";
  created_at: string;
}

export interface AdminStats {
  total_users: number;
  active_farmers: number;
  active_traders: number;
  total_trades: number;
  recent_users: RecentUser[];
}

export interface SystemHealth {
  database: string;
  database_healthy: boolean;
  last_scrape: string | null;
  api: string;
  api_healthy: boolean;
}

export interface Trader {
  id: string;
  user_id: string;
  store_name: string;
  verified: boolean;
  zone: string | null;
  created_at: string;
}

export interface VerifyResponse {
  id: string;
  store_name: string;
  verified: boolean;
}

export const adminApi = {
  getStats: () => api.get<AdminStats>("/admin/stats"),

  getHealth: () => api.get<SystemHealth>("/admin/health"),

  getTraders: (verified?: boolean) => {
    const params = verified !== undefined ? `?verified=${verified}` : "";
    return api.get<Trader[]>(`/admin/traders${params}`);
  },

  verifyTrader: (traderId: string) =>
    api.patch<VerifyResponse>(`/admin/traders/${traderId}/verify`),
};
