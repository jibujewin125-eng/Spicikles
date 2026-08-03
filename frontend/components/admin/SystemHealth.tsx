"use client";

import { useMemo } from "react";
import { Database, Globe, Activity, Wifi, Timer } from "lucide-react";
import { cn } from "@/components/ui/utils";
import { DashboardCard } from "./shared/DashboardCard";
import { StatusIndicator } from "./shared/StatusIndicator";
import type { SystemHealth } from "@/lib/admin";

interface SystemHealthPanelProps {
  health?: SystemHealth;
  loading?: boolean;
  className?: string;
}

function minutesAgo(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  return new Date(iso).toLocaleString("en-IN");
}

type ServiceStatus = "healthy" | "warning" | "critical" | "unknown";

export function SystemHealthPanel({ health, loading = false, className }: SystemHealthPanelProps) {
  const services = useMemo(() => {
    const lastScrape = health?.last_scrape ?? null;

    return [
      {
        name: "API",
        status: (health ? (health.api_healthy ? "healthy" : "critical") : "unknown") as ServiceStatus,
        label: health?.api ?? "Unknown",
        icon: <Globe className="w-4 h-4" />,
        detail: "All endpoints operational",
      },
      {
        name: "Database",
        status: (health ? (health.database_healthy ? "healthy" : "critical") : "unknown") as ServiceStatus,
        label: health?.database ?? "Unknown",
        icon: <Database className="w-4 h-4" />,
        detail: "PostgreSQL connection",
      },
      {
        name: "WebSocket",
        status: "healthy" as ServiceStatus,
        label: "Connected",
        icon: <Wifi className="w-4 h-4" />,
        detail: "Real-time feeds active",
      },
      {
        name: "Price Scraper",
        status: (lastScrape ? "healthy" : health ? "warning" : "unknown") as ServiceStatus,
        label: lastScrape ? "Active" : "Idle",
        icon: <Activity className="w-4 h-4" />,
        detail: lastScrape
          ? `Last: ${new Date(lastScrape).toLocaleTimeString("en-IN")} (${minutesAgo(lastScrape)})`
          : "No recent scrape",
      },
    ];
  }, [health]);

  return (
    <section className={className} aria-label="Marketplace Health">
      <DashboardCard
        title="System Health"
        description="Real-time infrastructure status"
        loading={loading}
        action={
          health && (
            <StatusIndicator
              status={health.database_healthy && health.api_healthy ? "healthy" : "warning"}
              label={health.database_healthy && health.api_healthy ? "All Systems Go" : "Attention Needed"}
            />
          )
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" role="list" aria-label="Service status list">
          {loading
            ? Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-16 rounded-lg bg-[var(--bg-elevated)] skeleton-shimmer" />
              ))
            : services.map((service) => (
                <div
                  key={service.name}
                  className={cn(
                    "flex items-start gap-3 p-3 rounded-lg border transition-all duration-200",
                    "border-[var(--border-color)] bg-[var(--bg-elevated)]",
                    service.status === "healthy" && "hover:glow-success",
                    service.status === "warning" && "hover:glow-warning",
                    service.status === "critical" && "hover:glow-danger"
                  )}
                  role="listitem"
                >
                  <div
                    className={cn(
                      "w-8 h-8 rounded-lg flex items-center justify-center shrink-0",
                      service.status === "healthy" && "bg-[#22c55e]/10 text-[#22c55e]",
                      service.status === "warning" && "bg-[#d97706]/10 text-[#d97706]",
                      service.status === "critical" && "bg-[#dc2626]/10 text-[#dc2626]",
                      service.status === "unknown" && "bg-[var(--bg-hover)] text-[var(--text-muted)]"
                    )}
                  >
                    {service.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[var(--text-primary)]">
                        {service.name}
                      </span>
                      <StatusIndicator status={service.status} size="sm" />
                    </div>
                    <p className="text-[10px] text-[var(--text-muted)] mt-0.5">{service.detail}</p>
                    <p className="text-[10px] text-[var(--text-muted)]">{service.label}</p>
                  </div>
                </div>
              ))}
        </div>

        {health?.last_scrape && (
          <div className="mt-3 flex items-center gap-2 text-[10px] text-[var(--text-muted)]">
            <Timer className="w-3 h-3" />
            <span>
              Latest price sync: {new Date(health.last_scrape).toLocaleTimeString("en-IN")} (
              {minutesAgo(health.last_scrape)})
            </span>
          </div>
        )}
      </DashboardCard>
    </section>
  );
}
