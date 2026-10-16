"use client";

/**
 * Administration console shell.
 *
 * Everything under `/admin` renders inside this layout, which supplies:
 *
 * - the access guard, so no console page has to check for itself,
 * - the section navigation,
 * - the command palette and its keyboard shortcut,
 * - and a persistent banner while an emergency control is engaged, because an
 *   operator must never be looking at the console while believing the platform
 *   is serving traffic normally.
 *
 * The shell intentionally reuses the existing application chrome — the platform
 * header and rail are provided by `AppShell` above this layout — rather than
 * introducing a second full-screen navigation, which would mean two competing
 * sidebars and two different mental models for the same account.
 */

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Command as CommandIcon, Siren } from "lucide-react";

import { AdminGuard } from "@/components/admin/AdminGuard";
import { AdminSectionNav } from "@/components/admin/AdminSectionNav";
import { CommandPalette, useCommandPaletteHotkey } from "@/components/admin/CommandPalette";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

interface EmergencyStatus {
  maintenance_mode: boolean;
  new_listings_paused: boolean;
  bidding_paused: boolean;
  reason: string | null;
}

/**
 * Banner shown while any emergency control is engaged.
 *
 * Read from the public status endpoint so it appears for every administrator
 * regardless of the permissions their role carries, and so it stays accurate
 * even if the account can read nothing else. Polled on an interval because an
 * operator may leave the console open across a shift.
 */
function EmergencyBanner() {
  const [status, setStatus] = React.useState<EmergencyStatus | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const next = await api.get<EmergencyStatus>("/emergency-status");
        if (!cancelled) setStatus(next);
      } catch {
        // A failed status read must not add noise to the console; the operator
        // has no action to take on the banner being unreachable.
      }
    };

    load();
    const timer = setInterval(load, 30_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  if (!status) return null;

  const engaged: string[] = [];
  if (status.maintenance_mode) engaged.push("maintenance mode");
  if (status.bidding_paused) engaged.push("bidding paused");
  if (status.new_listings_paused) engaged.push("new listings paused");

  if (engaged.length === 0) return null;

  return (
    <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <Siren className="h-4 w-4 shrink-0 text-destructive" aria-hidden />
        <span className="font-medium">Emergency control active:</span>
        <span>{engaged.join(", ")}</span>
        <Link href="/admin/emergency" className="ml-auto text-xs underline underline-offset-2">
          Review controls
        </Link>
      </div>
      {status.reason && (
        <p className="mt-1 text-xs text-muted-foreground">Stated reason: {status.reason}</p>
      )}
    </div>
  );
}

/** Title for the current section, derived from the path so it needs no registry. */
function useSectionTitle(): string {
  const pathname = usePathname();
  const segment = pathname.split("/").filter(Boolean)[1] ?? "";
  if (!segment) return "Console";
  return segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function ConsoleFrame({ children }: { children: React.ReactNode }) {
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const sectionTitle = useSectionTitle();

  useCommandPaletteHotkey(React.useCallback(() => setPaletteOpen(true), []));

  return (
    <div className="mx-auto min-h-screen max-w-[112rem] px-4 pb-10 pt-16 sm:px-6 sm:pt-20">
      <div className="flex flex-wrap items-center gap-3 pb-4">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Administration
          </p>
          <p className="font-display text-lg font-semibold leading-tight">{sectionTitle}</p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => setPaletteOpen(true)}
          className="ml-auto gap-2 text-muted-foreground"
        >
          <CommandIcon className="h-3.5 w-3.5" aria-hidden />
          <span className="hidden sm:inline">Search or jump to…</span>
          <span className="sm:hidden">Search</span>
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] font-medium sm:inline">
            Ctrl K
          </kbd>
        </Button>
      </div>

      <EmergencyBanner />

      <div className="mt-4 flex flex-col gap-6 lg:flex-row lg:gap-8">
        <AdminSectionNav />
        <div className="min-w-0 flex-1 space-y-5">{children}</div>
      </div>

      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminGuard>
      <ConsoleFrame>{children}</ConsoleFrame>
    </AdminGuard>
  );
}
