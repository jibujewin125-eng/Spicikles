"use client";

/**
 * System health.
 *
 * Two genuinely different questions, shown separately because conflating them is
 * misleading:
 *
 * - Is the platform itself working? The database and API.
 * - Is the data the platform serves current? Scraper successes and per-commodity
 *   freshness.
 *
 * Market-rate freshness is reported per commodity rather than as one number,
 * because a single stale commodity is a real problem that an average would hide.
 */

import * as React from "react";
import { AlertTriangle, CheckCircle2, Database, RefreshCw, Server, XCircle } from "lucide-react";

import { adminApi, type ScraperState } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import {
  AdminPageHeader,
  ErrorState,
  KeyValue,
  Panel,
  StatusPill,
  formatNumber,
  formatRelative,
} from "@/components/admin/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const SCRAPER_LABELS: Record<string, string> = {
  spices_board: "Spices Board",
  black_pepper: "Black pepper",
  turmeric: "Turmeric",
  nutmeg: "Nutmeg",
};

function scraperLabel(key: string): string {
  return SCRAPER_LABELS[key] ?? key.replace(/_/g, " ");
}

export default function AdminHealthPage() {
  const health = useAdminResource((signal) => adminApi.getHealth(), []);
  const scrapers = useAdminResource((signal) => adminApi.getScraperHealth(), []);

  const record = health.data;
  const scraperEntries = Object.entries(scrapers.data?.scrapers ?? {});
  const freshnessEntries = Object.entries(scrapers.data?.data_freshness ?? {});

  return (
    <>
      <AdminPageHeader
        title="System health"
        description="Whether the platform is serving, and whether the data it serves is current."
        onRefresh={() => {
          health.refetch();
          scrapers.refetch();
        }}
        refreshing={health.refreshing || scrapers.refreshing}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <Database className="h-3.5 w-3.5" aria-hidden />
            Database
          </div>
          {health.loading ? (
            <Skeleton className="mt-3 h-6 w-24" />
          ) : (
            <>
              <div className="mt-2 flex items-center gap-2">
                <span className="font-display text-lg font-semibold">{record?.database}</span>
                {record?.database_healthy ? (
                  <CheckCircle2 className="h-4 w-4 text-[var(--cardamom)]" aria-hidden />
                ) : (
                  <XCircle className="h-4 w-4 text-destructive" aria-hidden />
                )}
              </div>
              {record?.database_error && (
                <p className="mt-1 break-words text-xs text-destructive">{record.database_error}</p>
              )}
            </>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <Server className="h-3.5 w-3.5" aria-hidden />
            API
          </div>
          {health.loading ? (
            <Skeleton className="mt-3 h-6 w-24" />
          ) : (
            <div className="mt-2 flex items-center gap-2">
              <span className="font-display text-lg font-semibold">{record?.api}</span>
              {record?.api_healthy && (
                <CheckCircle2 className="h-4 w-4 text-[var(--cardamom)]" aria-hidden />
              )}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Last market rate
          </div>
          {health.loading ? (
            <Skeleton className="mt-3 h-6 w-28" />
          ) : (
            <>
              <div className="mt-2 font-display text-lg font-semibold">
                {record?.last_scrape ? formatRelative(record.last_scrape) : "Never"}
              </div>
              <div className="mt-1 flex items-center gap-2">
                {record?.last_scrape && (
                  <StatusPill status={record.scrape_stale ? "stale" : "fresh"} />
                )}
                {record?.hours_since_scrape != null && (
                  <span className="text-xs text-muted-foreground">
                    {record.hours_since_scrape}h ago
                  </span>
                )}
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Commodities tracked
          </div>
          {health.loading ? (
            <Skeleton className="mt-3 h-6 w-16" />
          ) : (
            <div className="mt-2 font-display text-lg font-semibold">
              {formatNumber(record?.rates_tracked)}
            </div>
          )}
        </div>
      </section>

      {record && record.scrape_stale && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <div>
            <p className="font-medium">Market rates are stale.</p>
            <p className="mt-0.5 text-muted-foreground">
              Price features are showing the last known values. Check the scrapers below.
            </p>
          </div>
        </div>
      )}

      <Panel
        title="Scrapers"
        description="In-process state since the API last restarted, including circuit-breaker status."
      >
        {scrapers.error ? (
          <ErrorState error={scrapers.error} onRetry={scrapers.refetch} />
        ) : scrapers.loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-12 w-full" />
            ))}
          </div>
        ) : scraperEntries.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">No scrapers are registered.</p>
        ) : (
          <ul className="divide-y divide-border">
            {scraperEntries.map(([key, state]) => {
              const breaker = (state as ScraperState).circuit_breaker;
              const healthy = breaker?.state === "closed" && state.consecutive_failures === 0;
              return (
                <li key={key} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium capitalize">{scraperLabel(key)}</span>
                      <StatusPill
                        status={healthy ? "operational" : breaker?.state === "open" ? "error" : "pending"}
                        label={
                          healthy
                            ? "Operational"
                            : breaker?.state === "open"
                              ? "Circuit open"
                              : `${state.consecutive_failures} consecutive failure${
                                  state.consecutive_failures === 1 ? "" : "s"
                                }`
                        }
                      />
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {state.total_successes.toLocaleString()} successes ·{" "}
                      {state.total_failures.toLocaleString()} failures
                      {state.last_success_at ? ` · last success ${formatRelative(state.last_success_at)}` : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-right text-xs text-muted-foreground">
                    <div>Circuit: {breaker?.state ?? "unknown"}</div>
                    <div className="tabular-nums">
                      {breaker?.failure_count ?? 0}/{breaker?.failure_threshold ?? 0} before open
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="Market data freshness"
        description="Reported per commodity. Stale rates are marked indicative rather than being served as current."
      >
        {scrapers.error ? (
          <ErrorState error={scrapers.error} onRetry={scrapers.refetch} />
        ) : scrapers.loading ? (
          <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        ) : freshnessEntries.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No rates have been recorded yet.
          </p>
        ) : (
          <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-4">
            {freshnessEntries.map(([commodity, freshness]) => (
              <div
                key={commodity}
                className={cn(
                  "rounded-lg border p-3",
                  freshness.is_stale
                    ? "border-[var(--turmeric)]/40 bg-[var(--turmeric)]/10"
                    : "border-border bg-background",
                )}
              >
                <div className="text-sm font-medium capitalize">
                  {commodity.replace(/_/g, " ")}
                </div>
                <div className="mt-1.5">
                  <StatusPill
                    status={freshness.status === "fresh" ? "active" : freshness.status === "stale" ? "stale" : "error"}
                    label={
                      freshness.status === "fresh"
                        ? "Fresh"
                        : freshness.status === "stale"
                          ? "Stale"
                          : "No data"
                    }
                  />
                </div>
                <div className="mt-2 text-xs text-muted-foreground">
                  {freshness.hours_since != null ? `${freshness.hours_since}h old` : "—"}
                </div>
              </div>
            ))}
          </div>
        )}
      </Panel>

      <Panel title="Checks" description="When each reading was taken.">
        <dl className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
          <KeyValue label="API checked">
            {record ? formatRelative(record.checked_at) : "—"}
          </KeyValue>
          <KeyValue label="Database">
            {record?.database_healthy ? "Reachable" : "Unreachable"}
          </KeyValue>
          <KeyValue label="Scrape freshness">
            {record?.last_scrape ? formatRelative(record.last_scrape) : "No scrape recorded"}
          </KeyValue>
          <KeyValue label="Tracked commodities">
            <span className="tabular-nums">{formatNumber(record?.rates_tracked)}</span>
          </KeyValue>
        </dl>
      </Panel>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <RefreshCw className="h-3.5 w-3.5" aria-hidden />
        Scraper state is held in process memory, so counters reset when the API restarts.
      </p>
    </>
  );
}
