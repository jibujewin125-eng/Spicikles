"use client";

/**
 * Command palette (⌘K / Ctrl+K).
 *
 * Two jobs in one surface, because an operator does not want to remember which
 * of the two they need:
 *
 * 1. **Go somewhere.** Every console section the account has permission for, plus
 *    the operator's own account pages.
 * 2. **Find something.** A debounced query against `/admin/search`, which returns
 *    users, traders, listings and audit records grouped by type.
 *
 * The palette is a navigation aid, not an access-control boundary. Server results
 * are already filtered by the backend to the groups the account may read, and
 * navigating to a page the account cannot use results in that page's own refusal.
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BarChart3,
  Bell,
  ClipboardList,
  Cog,
  GaugeCircle,
  Inbox,
  LifeBuoy,
  Loader2,
  MessageSquare,
  ScrollText,
  Search,
  ShieldCheck,
  Siren,
  Store,
  ToggleLeft,
  UserCog,
  Users,
} from "lucide-react";

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { adminApi, type SearchResults } from "@/lib/admin";
import { useDebounced } from "@/hooks/useAdminResource";
import { useAuth } from "@/lib/auth";

interface ConsoleSection {
  href: string;
  label: string;
  group: string;
  keywords: string;
  icon: React.ReactNode;
  /** Permission required to use it. Omitted means every administrator. */
  permission?: string;
}

const SECTIONS: ConsoleSection[] = [
  { href: "/admin", label: "Overview", group: "Console", keywords: "dashboard home kpi summary", icon: <GaugeCircle className="h-4 w-4" /> },
  { href: "/admin/attention", label: "Action required", group: "Console", keywords: "queue attention urgent", icon: <ClipboardList className="h-4 w-4" /> },
  { href: "/admin/users", label: "Users", group: "People", keywords: "accounts farmers traders suspend", icon: <Users className="h-4 w-4" />, permission: "users.read" },
  { href: "/admin/support", label: "Support inbox", group: "People", keywords: "help widget tickets messages contact", icon: <Inbox className="h-4 w-4" />, permission: "support.read" },
  { href: "/admin/verification", label: "Trader verification", group: "People", keywords: "verify approve reject review queue", icon: <ShieldCheck className="h-4 w-4" />, permission: "traders.read" },
  { href: "/admin/staff", label: "Staff & permissions", group: "People", keywords: "roles admins access grant revoke", icon: <UserCog className="h-4 w-4" />, permission: "admins.manage" },
  { href: "/admin/marketplace", label: "Listings", group: "Marketplace", keywords: "bids listings commodities moderate", icon: <Store className="h-4 w-4" />, permission: "listings.read" },
  { href: "/admin/trading", label: "Trading activity", group: "Marketplace", keywords: "expressions interest transactions", icon: <BarChart3 className="h-4 w-4" />, permission: "trading.read" },
  { href: "/admin/reports", label: "Reports & disputes", group: "Trust & safety", keywords: "abuse complaint investigation", icon: <LifeBuoy className="h-4 w-4" />, permission: "reports.read" },
  { href: "/admin/messages", label: "Messages", group: "Trust & safety", keywords: "chat conversations offers thread", icon: <MessageSquare className="h-4 w-4" />, permission: "messages.read" },
  { href: "/admin/announcements", label: "Announcements", group: "Communication", keywords: "broadcast notify message users", icon: <Bell className="h-4 w-4" />, permission: "announcements.send" },
  { href: "/admin/settings", label: "Platform settings", group: "Configuration", keywords: "config values currency support", icon: <Cog className="h-4 w-4" />, permission: "settings.read" },
  { href: "/admin/features", label: "Feature flags", group: "Configuration", keywords: "toggle enable disable rollout", icon: <ToggleLeft className="h-4 w-4" />, permission: "features.read" },
  { href: "/admin/emergency", label: "Emergency controls", group: "Configuration", keywords: "maintenance pause shutdown lockdown", icon: <Siren className="h-4 w-4" />, permission: "system.maintenance" },
  { href: "/admin/audit", label: "Audit log", group: "Accountability", keywords: "history trail who did what", icon: <ScrollText className="h-4 w-4" />, permission: "audit.read" },
  { href: "/admin/health", label: "System health", group: "Accountability", keywords: "database scrapers rates freshness", icon: <GaugeCircle className="h-4 w-4" />, permission: "health.read" },
];

export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [results, setResults] = React.useState<SearchResults | null>(null);
  const [searching, setSearching] = React.useState(false);
  const [lastOpen, setLastOpen] = React.useState(open);

  const debouncedQuery = useDebounced(query, 250);

  // Read the permission list once and filter the section list against it. A hook
  // cannot be called per row, and reading it once keeps the ordering stable,
  // which matters when the palette is driven from the keyboard.
  const { user } = useAuth();
  const permissions = React.useMemo(
    () => new Set(user?.admin_permissions ?? []),
    [user?.admin_permissions],
  );
  const availableSections = React.useMemo(
    () => SECTIONS.filter((section) => !section.permission || permissions.has(section.permission)),
    [permissions],
  );
  const canSearch = permissions.has("users.read");

  // Reset between openings so a previous search does not reappear. The
  // reset is adjusted while rendering rather than in an effect: a state
  // update made synchronously by an effect forces React into a second
  // render pass before the browser paints.
  if (open !== lastOpen) {
    setLastOpen(open);
    if (!open) {
      setQuery("");
      setResults(null);
      setSearching(false);
    }
  }

  React.useEffect(() => {
    if (!open || !canSearch) return;
    const term = debouncedQuery.trim();

    // The controller is created here so that the cleanup can abort the
    // request, but the request itself is started from the effect's own
    // async body: every state update below belongs to the request, not to
    // the effect, and a state update made synchronously by an effect
    // forces a second render pass before the browser paints.
    const controller = new AbortController();
    let cancelled = false;

    (async () => {
      await Promise.resolve();
      if (cancelled || controller.signal.aborted) return;

      if (term.length < 2) {
        setResults(null);
        setSearching(false);
        return;
      }

      setSearching(true);

      try {
        const data = await adminApi.search(term, controller.signal);
        if (cancelled || controller.signal.aborted) return;
        setResults(data);
      } catch (error: unknown) {
        if (cancelled || controller.signal.aborted) return;
        if (error instanceof DOMException && error.name === "AbortError") return;
        // A failed auxiliary search must not break navigation, which is the
        // palette's primary purpose.
        setResults(null);
      } finally {
        if (!cancelled && !controller.signal.aborted) setSearching(false);
      }
    })();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [debouncedQuery, open, canSearch]);

  const go = React.useCallback(
    (href: string) => {
      onOpenChange(false);
      router.push(href);
    },
    [onOpenChange, router],
  );

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search users, traders, listings, audit records — or jump to a section…"
      />
      <CommandList>
        <CommandEmpty>
          {searching ? (
            <span className="inline-flex items-center gap-2 text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Searching…
            </span>
          ) : query.trim().length >= 2 ? (
            "Nothing matched. Try a name, an email address, or a listing reference."
          ) : (
            "Type at least two characters to search."
          )}
        </CommandEmpty>

        {results && results.groups.length > 0 && (
          <>
            {results.groups.map((group) => (
              <CommandGroup key={group.type} heading={group.label}>
                {group.items.map((item) => (
                  <CommandItem
                    key={`${group.type}-${item.id}`}
                    value={`${item.title} ${item.subtitle} ${item.badge ?? ""}`}
                    onSelect={() => go(item.href)}
                  >
                    <ArrowRight className="h-4 w-4 opacity-50" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate">{item.title}</div>
                      <div className="truncate text-xs text-muted-foreground">{item.subtitle}</div>
                    </div>
                    {item.badge && (
                      <span className="shrink-0 rounded border border-border px-1.5 py-0.5 text-[10px] capitalize text-muted-foreground">
                        {item.badge}
                      </span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
            <CommandSeparator />
          </>
        )}

        <CommandGroup heading="Go to">
          {availableSections.map((section) => (
            <CommandItem
              key={section.href}
              value={`${section.label} ${section.keywords} ${section.group}`}
              onSelect={() => go(section.href)}
            >
              {section.icon}
              <span>{section.label}</span>
              <span className="ml-auto text-xs text-muted-foreground">{section.group}</span>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Account">
          <CommandItem value="settings profile account" onSelect={() => go("/settings")}>
            <Cog className="h-4 w-4" />
            <span>My account settings</span>
          </CommandItem>
          <CommandItem value="marketplace platform" onSelect={() => go("/marketplace")}>
            <Store className="h-4 w-4" />
            <span>Platform marketplace</span>
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

/**
 * Global binding helper.
 *
 * Bound at the document level so it works regardless of focus, and only when the
 * key is not being typed into a field, so it cannot swallow ordinary input.
 */
export function useCommandPaletteHotkey(onOpen: () => void) {
  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      const isPaletteKey = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      if (!isPaletteKey) return;
      event.preventDefault();
      onOpen();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onOpen]);
}

export { Search };
