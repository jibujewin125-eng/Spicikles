"use client";

import type { ReactNode } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { LogOut, Settings, UserRound } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cn } from "@/components/ui/utils";
import { UserAvatar } from "./UserAvatar";
import { roleLabel } from "./roleLabel";

interface AccountMenuProps {
  locale: string;
  /** Radix placement of the menu relative to the trigger. */
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  /** Trigger element (button). Rendered via asChild. */
  children: ReactNode;
  /** Called after navigation actions (e.g. close mobile drawer). */
  onNavigate?: () => void;
}

const itemClass =
  "flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[var(--text-secondary)] outline-none transition-colors duration-150 hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] focus-visible:bg-[var(--bg-hover)] focus-visible:text-[var(--text-primary)]";

/**
 * Shared account menu: identity header + View Profile + Account Settings + Sign Out.
 * Single source of truth is useAuth(). Radix handles outside-click, Escape,
 * keyboard navigation and focus management.
 */
export function AccountMenu({
  locale,
  side = "bottom",
  align = "end",
  sideOffset = 8,
  children,
  onNavigate,
}: AccountMenuProps) {
  const { user, logout } = useAuth();

  if (!user) return null;

  const displayName = user.name?.trim() || "User";
  const label = roleLabel(user.role);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{children}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          side={side}
          align={align}
          sideOffset={sideOffset}
          collisionPadding={12}
          className="z-[70] w-64 rounded-xl border border-[var(--border-color)] bg-[var(--bg-elevated)] p-1.5 shadow-xl"
        >
          {/* Identity header */}
          <div className="flex items-center gap-3 px-3 py-2.5">
            <UserAvatar name={displayName} avatar_url={user.avatar_url} size="md" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {displayName}
              </p>
              <p className="truncate text-xs text-[var(--text-muted)]">{user.email}</p>
              {label && (
                <span className="mt-1 inline-block rounded-full bg-[var(--cardamom)]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--cardamom-light)]">
                  {label}
                </span>
              )}
            </div>
          </div>

          <DropdownMenu.Separator className="my-1.5 h-px bg-[var(--border-color)]" />

          <DropdownMenu.Item asChild>
            <Link href={`/${locale}/profile`} onClick={onNavigate} className={itemClass}>
              <UserRound size={16} className="shrink-0" />
              View Profile
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link href={`/${locale}/settings`} onClick={onNavigate} className={itemClass}>
              <Settings size={16} className="shrink-0" />
              Account Settings
            </Link>
          </DropdownMenu.Item>

          <DropdownMenu.Separator className="my-1.5 h-px bg-[var(--border-color)]" />

          <DropdownMenu.Item
            onSelect={() => {
              onNavigate?.();
              logout();
            }}
            className={cn(itemClass, "text-[var(--danger)] hover:text-[var(--danger)] focus-visible:text-[var(--danger)]")}
          >
            <LogOut size={16} className="shrink-0" />
            Sign Out
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
