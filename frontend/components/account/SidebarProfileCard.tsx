"use client";

import { ChevronsUpDown } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cn } from "@/components/ui/utils";
import { AccountMenu } from "./AccountMenu";
import { UserAvatar } from "./UserAvatar";
import { accountSubtitle } from "./roleLabel";

interface SidebarProfileCardProps {
  locale: string;
  collapsed: boolean;
  /** Called after menu navigation (e.g. close mobile drawer). */
  onNavigate?: () => void;
  className?: string;
}

/**
 * Sidebar account gateway: the whole card is the menu trigger.
 * Expanded: avatar + name + "Role · Account" + chevron.
 * Collapsed: avatar button, menu opens to the right.
 */
export function SidebarProfileCard({ locale, collapsed, onNavigate, className }: SidebarProfileCardProps) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className={cn(collapsed && "flex justify-center", className)} aria-hidden>
        <div
          className={cn(
            "animate-pulse rounded-lg bg-[var(--bg-surface)]",
            collapsed ? "w-8 h-8 !rounded-full" : "w-full h-[60px]"
          )}
        />
      </div>
    );
  }

  if (!user) return null;

  const displayName = user.name?.trim() || "User";

  const trigger = collapsed ? (
    <button
      type="button"
      aria-label={`Open account menu for ${displayName}`}
      className="flex items-center justify-center rounded-full p-1 transition-colors duration-150 hover:bg-[var(--bg-hover)] focus-visible:outline-2 focus-visible:outline-[var(--cardamom-light)]"
    >
      <UserAvatar name={displayName} avatar_url={user.avatar_url} size="sm" />
    </button>
  ) : (
    <button
      type="button"
      aria-label={`Open account menu for ${displayName}`}
      className="flex w-full items-center gap-3 rounded-lg bg-[var(--bg-surface)] px-3 py-2.5 text-left transition-colors duration-150 hover:bg-[var(--bg-hover)] focus-visible:outline-2 focus-visible:outline-[var(--cardamom-light)]"
    >
      <UserAvatar name={displayName} avatar_url={user.avatar_url} size="sm" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold text-[var(--text-primary)]">
          {displayName}
        </span>
        <span className="block truncate text-xs text-[var(--text-muted)]">
          {accountSubtitle(user.role)}
        </span>
      </span>
      <ChevronsUpDown size={16} className="shrink-0 text-[var(--text-muted)]" aria-hidden />
    </button>
  );

  return (
    <AccountMenu
      locale={locale}
      side={collapsed ? "right" : "top"}
      align={collapsed ? "start" : "end"}
      sideOffset={10}
      onNavigate={onNavigate}
    >
      {trigger}
    </AccountMenu>
  );
}
