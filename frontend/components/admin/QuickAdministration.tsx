"use client";

import { ShieldCheck, RefreshCw } from "lucide-react";
import { DashboardCard } from "./shared/DashboardCard";
import { cn } from "@/components/ui/utils";

interface QuickAdministrationProps {
  onRefresh?: () => void;
  isRefreshing?: boolean;
  className?: string;
}

export function QuickAdministration({ onRefresh, isRefreshing = false, className }: QuickAdministrationProps) {
  const scrollToVerifications = () => {
    document.getElementById("verifications")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section className={className} aria-label="Quick Administration">
      <DashboardCard
        title="Quick Administration"
        description="Common administrative actions"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            onClick={scrollToVerifications}
            className={cn(
              "flex flex-col items-center gap-2 p-3 rounded-lg border transition-all duration-200",
              "border-[var(--border-color)] bg-[var(--bg-elevated)]",
              "hover:border-[var(--border-strong)] hover:shadow-sm",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22c55e] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]",
              "group cursor-pointer"
            )}
            aria-label="Verify Traders"
          >
            <div
              className={cn(
                "w-9 h-9 rounded-lg flex items-center justify-center transition-colors",
                "bg-[#d97706]/10 text-[#d97706]",
                "group-hover:scale-105 transition-transform"
              )}
            >
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div className="text-center">
              <p className="text-xs font-medium text-[var(--text-primary)]">Verify Traders</p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">Review pending verifications</p>
            </div>
          </button>

          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className={cn(
              "flex flex-col items-center gap-2 p-3 rounded-lg border transition-all duration-200",
              "border-[var(--border-color)] bg-[var(--bg-elevated)]",
              "hover:border-[var(--border-strong)] hover:shadow-sm",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22c55e] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-surface)]",
              "disabled:opacity-60 group cursor-pointer"
            )}
            aria-label="Refresh Analytics"
          >
            <div
              className={cn(
                "w-9 h-9 rounded-lg flex items-center justify-center transition-colors",
                "bg-[var(--bg-hover)] text-[var(--text-secondary)]",
                "group-hover:scale-105 transition-transform"
              )}
            >
              <RefreshCw className={cn("w-4 h-4", isRefreshing && "animate-spin")} />
            </div>
            <div className="text-center">
              <p className="text-xs font-medium text-[var(--text-primary)]">Refresh Analytics</p>
              <p className="text-[10px] text-[var(--text-muted)] mt-0.5">Force data refresh</p>
            </div>
          </button>
        </div>
      </DashboardCard>
    </section>
  );
}
