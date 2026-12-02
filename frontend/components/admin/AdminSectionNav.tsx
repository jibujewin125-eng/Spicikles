"use client";

/**
 * Console section navigation.
 *
 * The application shell already provides the platform-level rail, so the console
 * adds a lighter, contextual second level rather than a competing sidebar. It
 * scrolls horizontally on narrow screens and settles into a sticky column on
 * wide ones, and it keeps its own collapse preference in local storage.
 *
 * Items the account has no permission for are not rendered at all. The backend
 * re-checks every permission on every request, so this only avoids offering
 * doors that will not open.
 */

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  ChevronDown,
  ClipboardList,
  Cog,
  GaugeCircle,
  Inbox,
  LifeBuoy,
  Mail,
  MessageSquare,
  ScrollText,
  ShieldCheck,
  Siren,
  Star,
  Store,
  ToggleLeft,
  UserCog,
  Users,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  /** Permission required. Absent means the item is available to all administrators. */
  permission?: string;
  /** Only highlight on an exact path match, for index routes. */
  exact?: boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { href: "/admin", label: "Console", icon: <GaugeCircle className="h-4 w-4" />, exact: true },
      { href: "/admin/attention", label: "Action required", icon: <ClipboardList className="h-4 w-4" /> },
      { href: "/admin/analytics", label: "Analytics", icon: <BarChart3 className="h-4 w-4" />, permission: "analytics.read" },
      { href: "/admin/reviews", label: "App reviews", icon: <Star className="h-4 w-4" />, permission: "reviews.read" },
    ],
  },
  {
    label: "People",
    items: [
      { href: "/admin/users", label: "Users", icon: <Users className="h-4 w-4" />, permission: "users.read" },
      { href: "/admin/support", label: "Support inbox", icon: <Inbox className="h-4 w-4" />, permission: "support.read" },
      { href: "/admin/verification", label: "Verification", icon: <ShieldCheck className="h-4 w-4" />, permission: "traders.read" },
      { href: "/admin/staff", label: "Staff & roles", icon: <UserCog className="h-4 w-4" />, permission: "admins.manage" },
    ],
  },
  {
    label: "Marketplace",
    items: [
      { href: "/admin/marketplace", label: "Listings", icon: <Store className="h-4 w-4" />, permission: "listings.read" },
      { href: "/admin/trading", label: "Trading", icon: <BarChart3 className="h-4 w-4" />, permission: "trading.read" },
      { href: "/admin/reports", label: "Reports", icon: <LifeBuoy className="h-4 w-4" />, permission: "reports.read" },
      { href: "/admin/messages", label: "Messages", icon: <MessageSquare className="h-4 w-4" />, permission: "messages.read" },
    ],
  },
  {
    label: "Operations",
    items: [
      { href: "/admin/announcements", label: "Announcements", icon: <Bell className="h-4 w-4" />, permission: "announcements.send" },
      { href: "/admin/communications", label: "Communications", icon: <Mail className="h-4 w-4" />, permission: "notifications.manage" },
      { href: "/admin/settings", label: "Settings", icon: <Cog className="h-4 w-4" />, permission: "settings.read" },
      { href: "/admin/features", label: "Feature flags", icon: <ToggleLeft className="h-4 w-4" />, permission: "features.read" },
      { href: "/admin/emergency", label: "Emergency", icon: <Siren className="h-4 w-4" />, permission: "system.maintenance" },
    ],
  },
  {
    label: "Accountability",
    items: [
      { href: "/admin/audit", label: "Audit log", icon: <ScrollText className="h-4 w-4" />, permission: "audit.read" },
      { href: "/admin/health", label: "System health", icon: <GaugeCircle className="h-4 w-4" />, permission: "health.read" },
    ],
  },
];

function isActive(pathname: string, item: NavItem): boolean {
  if (item.exact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AdminSectionNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const [lastPathname, setLastPathname] = React.useState(pathname);

  const permissions = React.useMemo(
    () => new Set(user?.admin_permissions ?? []),
    [user?.admin_permissions],
  );

  const groups = React.useMemo(
    () =>
      NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => !item.permission || permissions.has(item.permission)),
      })).filter((group) => group.items.length > 0),
    [permissions],
  );

  // Collapse the mobile panel on navigation, otherwise it covers the page the
  // operator just asked for. The collapse is adjusted while rendering rather
  // than in an effect: a state update made synchronously by an effect forces
  // React into a second render pass before the browser paints.
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setMobileOpen(false);
  }

  const currentLabel = React.useMemo(() => {
    for (const group of groups) {
      for (const item of group.items) {
        if (isActive(pathname, item)) return item.label;
      }
    }
    return "Console";
  }, [groups, pathname]);

  const navigation = (
    <nav aria-label="Console sections" className="space-y-4">
      {groups.map((group) => (
        <div key={group.label}>
          <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {group.label}
          </div>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const active = isActive(pathname, item);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
                      active
                        ? "bg-[var(--cardamom)]/12 text-foreground"
                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                    )}
                  >
                    <span className={cn("shrink-0", active && "text-[var(--cardamom)]")}>{item.icon}</span>
                    <span className="truncate">{item.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <>
      {/* Narrow screens: a disclosure that reveals the full list. */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen((open) => !open)}
          aria-expanded={mobileOpen}
          className="flex w-full items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-sm"
        >
          <span className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Section</span>
            <span className="font-medium">{currentLabel}</span>
          </span>
          <ChevronDown
            className={cn("h-4 w-4 text-muted-foreground transition-transform", mobileOpen && "rotate-180")}
            aria-hidden
          />
        </button>
        {mobileOpen && (
          <div className="mt-2 rounded-lg border border-border bg-card p-2">{navigation}</div>
        )}
      </div>

      {/* Wide screens: a sticky column beside the content. */}
      <aside className="hidden w-56 shrink-0 lg:block">
        <div className="sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto pb-6 pr-1">{navigation}</div>
      </aside>
    </>
  );
}
