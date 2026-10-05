"use client";

import { Users, Sprout, Store, ArrowRightLeft } from "lucide-react";
import { cn } from "@/components/ui/utils";
import { DashboardCard } from "./shared/DashboardCard";
import { AnimatedNumber } from "./shared/AnimatedNumber";
import type { AdminStats } from "@/lib/admin";

const CARDAMOM = "#22c55e";
const TURMERIC = "#d97706";

interface KpiStripProps {
  stats?: AdminStats;
  loading?: boolean;
  className?: string;
}

export function KpiStrip({ stats, loading, className }: KpiStripProps) {
  if (loading) {
    return (
      <div className={cn("grid grid-cols-2 md:grid-cols-4 gap-3", className)}>
        {Array.from({ length: 4 }).map((_, i) => (
          <DashboardCard key={i} loading />
        ))}
      </div>
    );
  }

  const kpis = [
    {
      label: "Total Users",
      value: stats?.total_users ?? 0,
      icon: <Users className="w-4 h-4" />,
      color: CARDAMOM,
      bgColor: "rgb(var(--brand-rgb) / 0.08)",
      delay: 0,
    },
    {
      label: "Active Farmers",
      value: stats?.active_farmers ?? 0,
      icon: <Sprout className="w-4 h-4" />,
      color: CARDAMOM,
      bgColor: "rgb(var(--brand-rgb) / 0.08)",
      delay: 80,
    },
    {
      label: "Active Traders",
      value: stats?.active_traders ?? 0,
      icon: <Store className="w-4 h-4" />,
      color: TURMERIC,
      bgColor: "rgba(217, 119, 6, 0.08)",
      delay: 160,
    },
    {
      label: "Total Trades",
      value: stats?.total_trades ?? 0,
      icon: <ArrowRightLeft className="w-4 h-4" />,
      color: TURMERIC,
      bgColor: "rgba(217, 119, 6, 0.08)",
      delay: 240,
    },
  ];

  return (
    <section
      className={cn("grid grid-cols-2 md:grid-cols-4 gap-3", className)}
      aria-label="Key performance indicators"
    >
      {kpis.map((kpi) => (
        <div key={kpi.label} className="stagger-fade-in" style={{ animationDelay: `${kpi.delay}ms` }}>
          <div
            className={cn(
              "relative overflow-hidden rounded-xl border border-border bg-card p-4",
              "card-hover-glow transition-all duration-300",
              "hover:border-[var(--border-strong)]"
            )}
          >
            <div
              className="absolute top-0 left-0 right-0 h-px"
              style={{ background: `linear-gradient(90deg, transparent, ${kpi.color}, transparent)` }}
            />
            <div className="flex items-start justify-between mb-3">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: kpi.bgColor, color: kpi.color }}
              >
                {kpi.icon}
              </div>
            </div>
            <div className="space-y-0.5">
              <AnimatedNumber
                value={kpi.value}
                className="text-xl font-bold text-[var(--text-primary)] tabular-nums"
                duration={1000}
                delay={kpi.delay}
              />
              <p className="text-[11px] text-[var(--text-muted)] leading-tight">{kpi.label}</p>
            </div>
          </div>
        </div>
      ))}
    </section>
  );
}
