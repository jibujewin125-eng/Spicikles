"use client";

import { sanitize } from "@/lib/sanitize";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DashboardCard } from "./shared/DashboardCard";
import { cn } from "@/components/ui/utils";
import type { RecentUser } from "@/lib/admin";

interface RecentActivityFeedProps {
  users?: RecentUser[];
  loading?: boolean;
  className?: string;
}

const roleConfig = {
  farmer: {
    label: "Farmer",
    color: "text-[#22c55e]",
    bg: "bg-[#22c55e]/10",
    border: "border-[#22c55e]/20",
    initials: "F",
  },
  trader: {
    label: "Trader",
    color: "text-[#d97706]",
    bg: "bg-[#d97706]/10",
    border: "border-[#d97706]/20",
    initials: "T",
  },
  admin: {
    label: "Admin",
    color: "text-[#b45309]",
    bg: "bg-[#b45309]/10",
    border: "border-[#b45309]/20",
    initials: "A",
  },
} as const;

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

function timeAgo(iso: string): string {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-IN");
}

export function RecentActivityFeed({ users, loading, className }: RecentActivityFeedProps) {
  if (loading) {
    return (
      <DashboardCard title="Recent Activity" description="Latest marketplace registrations" className={className}>
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-[var(--bg-elevated)] skeleton-shimmer" />
              <div className="flex-1">
                <div className="h-3 w-24 bg-[var(--bg-elevated)] skeleton-shimmer rounded" />
                <div className="h-2 w-32 bg-[var(--bg-elevated)] skeleton-shimmer rounded mt-1" />
              </div>
            </div>
          ))}
        </div>
      </DashboardCard>
    );
  }

  return (
    <section className={className} aria-label="Recent Activity Feed">
      <DashboardCard
        title="Recent Activity"
        description="Latest marketplace registrations"
      >
        <div className="space-y-1 max-h-96 overflow-y-auto scrollbar-thin" role="list" aria-label="Recent user registrations">
          {users && users.length > 0 ? (
            users.map((user, index) => (
              <ActivityItem key={user.id} user={user} index={index} />
            ))
          ) : (
            <div className="text-center py-8 text-xs text-[var(--text-muted)]">
              No recent activity
            </div>
          )}
        </div>
      </DashboardCard>
    </section>
  );
}

function ActivityItem({ user, index }: { user: RecentUser; index: number }) {
  const config = roleConfig[user.role as keyof typeof roleConfig] || roleConfig.farmer;
  const initials = getInitials(user.name);
  const name = sanitize(user.name) || "User";

  return (
    <div
      className="stagger-fade-in flex items-center gap-3 p-2.5 rounded-lg hover:bg-[var(--bg-hover)] transition-colors duration-150"
      style={{ animationDelay: `${index * 60}ms` }}
      role="listitem"
    >
      <Avatar className="w-8 h-8">
        <AvatarFallback className={cn("text-[10px] font-semibold", config.bg, config.color)}>
          {initials}
        </AvatarFallback>
      </Avatar>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-[var(--text-primary)] truncate">
            {name}
          </span>
          <Badge
            className={cn(
              "text-[9px] px-1.5 py-0 shrink-0",
              config.bg,
              config.color,
              config.border
            )}
            variant="outline"
          >
            {config.label}
          </Badge>
        </div>
        <p className="text-[11px] text-[var(--text-muted)] truncate">{sanitize(user.email)}</p>
      </div>

      <span className="text-[10px] text-[var(--text-muted)] shrink-0 whitespace-nowrap">
        {timeAgo(user.created_at)}
      </span>
    </div>
  );
}
