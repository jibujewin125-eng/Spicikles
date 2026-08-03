"use client";

import { RefreshCw, Calendar, Clock } from "lucide-react";
import { LiveBadge } from "./shared/LiveBadge";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/utils";

interface ExecutiveHeaderProps {
  lastSync?: string;
  onRefresh?: () => void;
  isRefreshing?: boolean;
  className?: string;
}

export function ExecutiveHeader({
  lastSync,
  onRefresh,
  isRefreshing = false,
  className,
}: ExecutiveHeaderProps) {
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const formattedDate = now.toLocaleDateString("en-IN", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });
  const lastSyncTime = lastSync
    ? new Date(lastSync).toLocaleTimeString("en-IN")
    : null;

  return (
    <section
      className={cn("space-y-4", className)}
      aria-label="Executive header"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-1">
          <p className="text-sm text-[var(--text-muted)] font-medium">{greeting}</p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] tracking-tight">
            Admin Dashboard
          </h1>
          <div className="flex items-center gap-3 text-xs text-[var(--text-muted)]">
            <span className="flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              {formattedDate}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <LiveBadge />

          {lastSyncTime && (
            <span className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <Clock className="w-3 h-3" />
              Last sync: {lastSyncTime}
            </span>
          )}

          <Button
            variant="ghost"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Refresh dashboard data"
          >
            <RefreshCw
              className={cn("w-4 h-4", isRefreshing && "animate-spin")}
            />
          </Button>
        </div>
      </div>
    </section>
  );
}
