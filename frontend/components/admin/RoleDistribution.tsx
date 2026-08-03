"use client";

import { useMemo } from "react";
import { DonutChart } from "./charts/DonutChart";
import { DashboardCard } from "./shared/DashboardCard";
import type { AdminStats } from "@/lib/admin";

interface RoleDistributionProps {
  stats?: AdminStats;
  loading?: boolean;
  className?: string;
}

export function RoleDistribution({ stats, loading, className }: RoleDistributionProps) {
  const data = useMemo(() => {
    if (!stats) return [];
    const farmers = stats.active_farmers ?? 0;
    const traders = stats.active_traders ?? 0;
    const others = Math.max(0, (stats.total_users ?? 0) - farmers - traders);

    const segments = [
      { label: "Farmers", value: farmers, color: "#22c55e" },
      { label: "Traders", value: traders, color: "#d97706" },
    ];
    if (others > 0) {
      segments.push({ label: "Others", value: others, color: "#78716c" });
    }
    return segments.filter((d) => d.value > 0);
  }, [stats]);

  return (
    <DashboardCard
      title="Role Distribution"
      description="User type breakdown"
      loading={loading}
      className={className}
    >
      {data.length > 0 ? (
        <DonutChart data={data} size={160} strokeWidth={28} />
      ) : (
        <div className="text-center py-8 text-xs text-[var(--text-muted)]">
          No data available yet
        </div>
      )}
    </DashboardCard>
  );
}
