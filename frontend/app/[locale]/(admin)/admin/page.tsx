"use client";
import { useAuth } from "@/lib/auth";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { useCallback, useEffect, useState } from "react";
import { adminApi, type AdminStats, type SystemHealth, type Trader } from "@/lib/admin";
import { ExecutiveHeader } from "@/components/admin/ExecutiveHeader";
import { KpiStrip } from "@/components/admin/KpiStrip";
import { RoleDistribution } from "@/components/admin/RoleDistribution";
import { OperationalCenter } from "@/components/admin/OperationalCenter";
import { SystemHealthPanel } from "@/components/admin/SystemHealth";
import { RecentActivityFeed } from "@/components/admin/RecentActivityFeed";
import { QuickAdministration } from "@/components/admin/QuickAdministration";

export default function AdminPage() {
  const { user, loading } = useAuth();
  const router = useNavigationRouter();
  const [stats, setStats] = useState<AdminStats | undefined>(undefined);
  const [statsLoading, setStatsLoading] = useState(true);
  const [health, setHealth] = useState<SystemHealth | undefined>(undefined);
  const [healthLoading, setHealthLoading] = useState(true);
  const [traders, setTraders] = useState<Trader[]>([]);
  const [tradersLoading, setTradersLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const loadStats = useCallback(async () => {
    try {
      const data = await adminApi.getStats();
      setStats(data);
    } catch {
      // Errors handled silently; session expiry is handled by lib/api
    } finally {
      setStatsLoading(false);
    }
  }, []);

  const loadHealth = useCallback(async () => {
    try {
      const data = await adminApi.getHealth();
      setHealth(data);
    } catch {
      // Errors handled silently; session expiry is handled by lib/api
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const loadTraders = useCallback(async () => {
    try {
      const data = await adminApi.getTraders();
      setTraders(Array.isArray(data) ? data : []);
    } catch {
      // Errors handled silently; session expiry is handled by lib/api
    } finally {
      setTradersLoading(false);
    }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "admin") {
      router.replace("/");
      return;
    }

    loadStats();
    loadHealth();
    loadTraders();

    const statsTimer = setInterval(loadStats, 30000);
    const healthTimer = setInterval(loadHealth, 15000);
    return () => {
      clearInterval(statsTimer);
      clearInterval(healthTimer);
    };
  }, [user, loading, router, loadStats, loadHealth, loadTraders]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await Promise.allSettled([loadStats(), loadHealth(), loadTraders()]);
    setTimeout(() => setIsRefreshing(false), 500);
  }, [loadStats, loadHealth, loadTraders]);

  const handleTraderVerified = useCallback(() => {
    loadTraders();
    loadStats();
  }, [loadTraders, loadStats]);

  if (loading || !user || user.role !== "admin") {
    return null;
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20 pb-6 sm:pb-8 min-h-screen space-y-6">
      <ExecutiveHeader
        lastSync={stats?.recent_users?.[0]?.created_at}
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing}
      />

      <KpiStrip stats={stats} loading={statsLoading} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <RoleDistribution stats={stats} loading={statsLoading} />
        <SystemHealthPanel health={health} loading={healthLoading} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <OperationalCenter
          traders={traders}
          loading={tradersLoading}
          onVerified={handleTraderVerified}
        />
        <RecentActivityFeed users={stats?.recent_users} loading={statsLoading} />
      </div>

      <QuickAdministration onRefresh={handleRefresh} isRefreshing={isRefreshing} />

      <footer className="pt-6 pb-8 border-t border-border">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span>Spicikles Admin Console — Kerala&apos;s Premium Spice Marketplace</span>
          <span>Protected by admin authentication</span>
        </div>
      </footer>
    </div>
  );
}
