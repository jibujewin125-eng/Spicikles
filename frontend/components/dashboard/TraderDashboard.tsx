'use client';
import { useAuth } from "@/lib/auth";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { KpiCard } from "./KpiCard";
import { MarketOverview } from "./MarketOverview";
import { ExpressionsTable } from "./ExpressionsTable";
import { ActivityFeed } from "./ActivityFeed";
import { QuickActions } from "./QuickActions";
import { ProcurementPipeline } from "./ProcurementPipeline";
import { StoreLocationCard } from "./StoreLocationCard";
import { Gavel, Users, TrendingUp, BarChart3 } from "lucide-react";

export function TraderDashboard() {
  const { user } = useAuth();

  const timeOfDay = new Date().getHours() < 12 ? "Morning" : new Date().getHours() < 17 ? "Afternoon" : "Evening";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20 pb-24 sm:pb-28 min-h-screen">
      <div className="flex items-center justify-between mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary live-pulse" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Trader</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight" style={{ fontFamily: "var(--font-display)" }}>
            Good {timeOfDay}, {user?.name?.split(" ")[0] || "Trader"}
          </h1>
        </div>

      </div>

      <QuickActions />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 stagger-in">
        <KpiCard
          label="Active Bids"
          value={8}
          change={14}
          icon={<Gavel className="w-5 h-5 text-primary" />}
          color="bg-primary/10"
        />
        <KpiCard
          label="Expressions"
          value={48}
          change={25}
          icon={<Users className="w-5 h-5 text-amber-400" />}
          color="bg-amber-500/10"
        />
        <KpiCard
          label="Volume"
          value="2.4t"
          change={15}
          icon={<TrendingUp className="w-5 h-5 text-blue-400" />}
          color="bg-blue-500/10"
        />
        <KpiCard
          label="Conversion"
          value="38%"
          change={2}
          icon={<BarChart3 className="w-5 h-5 text-green-400" />}
          color="bg-green-500/10"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-8">
        <StoreLocationCard />
        <MarketOverview />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 mt-8">
        <ProcurementPipeline />
        <div />
      </div>

      <div className="mt-8">
        <ExpressionsTable />
      </div>

      <div className="mt-8">
        <ActivityFeed />
      </div>
    </div>
  );
}
