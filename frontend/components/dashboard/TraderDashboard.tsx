'use client';
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { KpiCard } from "./KpiCard";
import { MarketOverview } from "./MarketOverview";
import { ExpressionsTable } from "./ExpressionsTable";
import { QuickActions } from "./QuickActions";
import { ProcurementPipeline } from "./ProcurementPipeline";
import { Gavel, Users, TrendingUp, BarChart3, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";

interface DashboardStats {
  active_bids: number;
  total_expressions: number;
  total_volume_kg: number;
  conversion_rate: number;
  total_bids: number;
  accepted_count: number;
}

export function TraderDashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);

  useEffect(() => {
    fetch("/api/traders/stats", { credentials: "include" })
      .then(r => r.json())
      .then(d => setStats(d))
      .catch((err) => console.error("[TraderDashboard] Failed to load stats:", err))
      .finally(() => setLoadingStats(false));
  }, []);

  const timeOfDay = new Date().getHours() < 12 ? "Morning" : new Date().getHours() < 17 ? "Afternoon" : "Evening";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20 pb-8 min-h-screen">
      <div className="flex items-center justify-between mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Trader</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Good {timeOfDay}, {user?.name?.split(" ")[0] || "Trader"}
          </h1>
        </div>
      </div>

      <QuickActions />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
        <KpiCard
          label="Active Bids"
          value={loadingStats ? "—" : (stats?.active_bids ?? 0)}
          change={0}
          icon={<Gavel className="w-5 h-5 text-primary" />}
          color="bg-primary/10"
          loading={loadingStats}
        />
        <KpiCard
          label="Expressions"
          value={loadingStats ? "—" : (stats?.total_expressions ?? 0)}
          change={0}
          icon={<Users className="w-5 h-5 text-amber-400" />}
          color="bg-amber-500/10"
          loading={loadingStats}
        />
        <KpiCard
          label="Volume"
          value={loadingStats ? "—" : `${((stats?.total_volume_kg ?? 0) / 1000).toFixed(1)}t`}
          change={0}
          icon={<TrendingUp className="w-5 h-5 text-blue-400" />}
          color="bg-blue-500/10"
          loading={loadingStats}
        />
        <KpiCard
          label="Conversion"
          value={loadingStats ? "—" : `${stats?.conversion_rate ?? 0}%`}
          change={0}
          icon={<BarChart3 className="w-5 h-5 text-green-400" />}
          color="bg-green-500/10"
          loading={loadingStats}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-8">
        <MarketOverview />
      </div>

      <div className="mt-8">
        <ExpressionsTable />
      </div>

      <div className="mt-8">
        <ProcurementPipeline stats={stats} loading={loadingStats} />
      </div>
    </div>
  );
}
