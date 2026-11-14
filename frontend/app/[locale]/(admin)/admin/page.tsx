"use client";

/**
 * Console overview.
 *
 * Every figure on this page is a count of rows that exist, read from the
 * database on this request. Nothing is modelled, sampled or projected: the
 * deltas compare the last seven days against the total that came before, and
 * where there is no baseline to compare against the delta is omitted rather
 * than shown as zero.
 */

import * as React from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bell,
  LifeBuoy,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { adminApi } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  Panel,
  StatusPill,
  StatTile,
  formatNumber,
  formatRelative,
  humanizeAction,
} from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const SERIES_COLOURS: Record<string, string> = {
  farmers: "var(--cardamom)",
  traders: "#38bdf8",
  bids: "var(--turmeric)",
  expressions: "#a78bfa",
};

const RANGES = [
  { days: 7, label: "7d" },
  { days: 30, label: "30d" },
  { days: 90, label: "90d" },
];

export default function AdminOverviewPage() {
  const canAnalytics = useHasPermission("analytics.read");
  const [rangeDays, setRangeDays] = React.useState(30);

  const stats = useAdminResource((signal) => adminApi.getStats(), []);
  const attention = useAdminResource((signal) => adminApi.getAttention(), []);
  const activity = useAdminResource((signal) => adminApi.getActivity(8), []);

  const series = useAdminResource(
    (signal) => adminApi.getActivitySeries(rangeDays),
    [rangeDays],
    { enabled: canAnalytics },
  );

  const data = stats.data;
  const deltas = data?.deltas;
  const windowDays = deltas?.window_days ?? 7;

  const seriesData = series.data;
  const chartData = React.useMemo(() => {
    if (!seriesData) return [];
    return seriesData.days.map((day, index) => {
      const point: Record<string, string | number> = { day };
      for (const key of Object.keys(seriesData.series) as (keyof typeof seriesData.series)[]) {
        point[key] = seriesData.series[key][index] ?? 0;
      }
      return point;
    });
  }, [seriesData]);

  const topAttention = attention.data?.items.slice(0, 3) ?? [];

  return (
    <>
      <AdminPageHeader
        title="Console"
        description="Platform-wide state, and the queues that need a decision."
        onRefresh={() => {
          stats.refetch();
          attention.refetch();
          activity.refetch();
          series.refetch();
        }}
        refreshing={stats.refreshing || attention.refreshing || activity.refreshing}
      />

      {stats.error && !data ? (
        <Panel>
          <ErrorState error={stats.error} onRetry={stats.refetch} />
        </Panel>
      ) : (
        <>
          {/* Counts of what exists right now. */}
          <section aria-label="Platform totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              label="Accounts"
              value={formatNumber(data?.total_users)}
              hint={`${formatNumber(data?.active_farmers)} farmers · ${formatNumber(data?.active_traders)} traders`}
              delta={deltas ? deltas.new_users : undefined}
              deltaLabel={`vs previous period`}
              loading={stats.loading}
            />
            <StatTile
              label="Active listings"
              value={formatNumber(data?.active_bids)}
              hint="Bids a farmer can currently see"
              delta={deltas ? deltas.new_bids : undefined}
              loading={stats.loading}
              href="/admin/marketplace"
            />
            <StatTile
              label="Verification queue"
              value={formatNumber(data?.pending_verifications)}
              hint={
                data && data.pending_verifications > 0
                  ? "Traders waiting on a decision"
                  : "Nothing waiting"
              }
              trend="down-is-good"
              loading={stats.loading}
              href="/admin/verification"
            />
            <StatTile
              label="Open reports"
              value={formatNumber(data?.open_reports)}
              hint="Farmer-reported problems not yet resolved"
              trend="down-is-good"
              loading={stats.loading}
              href="/admin/reports"
            />
          </section>

          {/* A second row for the things an operator checks less often. */}
          <section aria-label="Marketplace and trust totals" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <StatTile
              label="Expressions of interest"
              value={formatNumber(data?.open_expressions)}
              hint="Open farmer enquiries on listings"
              delta={deltas ? deltas.new_expressions : undefined}
              loading={stats.loading}
              href="/admin/trading"
            />
            <StatTile
              label="Verified traders"
              value={formatNumber(data?.verified_traders)}
              hint={`${formatNumber(deltas?.traders_verified)} approved in the last ${windowDays} days`}
              loading={stats.loading}
              href="/admin/verification?verification_status=approved"
            />
            <StatTile
              label="Transactions logged"
              value={formatNumber(data?.total_trades)}
              hint="Recorded completion events"
              loading={stats.loading}
            />
            <StatTile
              label="Suspended accounts"
              value={formatNumber(data?.suspended_accounts)}
              hint="Currently restricted from signing in"
              loading={stats.loading}
              href="/admin/users?status=suspended"
            />
          </section>
        </>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Action required */}
        <Panel
          title="Action required"
          description="Drawn from live counts, most urgent first."
          actions={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/attention">
                All queues <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </Button>
          }
        >
          {attention.error ? (
            <ErrorState error={attention.error} onRetry={attention.refetch} />
          ) : attention.loading ? (
            <ul className="divide-y divide-border">
              {Array.from({ length: 3 }).map((_, index) => (
                <li key={index} className="px-4 py-3">
                  <Skeleton className="h-4 w-48 max-w-full" />
                  <Skeleton className="mt-2 h-3 w-64 max-w-full" />
                </li>
              ))}
            </ul>
          ) : topAttention.length === 0 ? (
            <EmptyState
              title="Nothing is waiting"
              description="No verification backlog, no unresolved reports, and market data is fresh."
              icon={<ShieldCheck className="h-6 w-6 text-[var(--cardamom)]" />}
            />
          ) : (
            <ul className="divide-y divide-border">
              {topAttention.map((item) => (
                <li key={item.id}>
                  <Link
                    href={item.href}
                    className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/40"
                  >
                    <AlertTriangle
                      className={cn(
                        "mt-0.5 h-4 w-4 shrink-0",
                        item.severity === "critical" || item.severity === "high"
                          ? "text-[var(--turmeric)]"
                          : "text-muted-foreground",
                      )}
                      aria-hidden
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{item.title}</span>
                        {typeof item.count === "number" && (
                          <span className="rounded-full border border-border px-1.5 text-[11px] tabular-nums text-muted-foreground">
                            {item.count.toLocaleString()}
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
                    </div>
                    <span className="shrink-0 self-center text-xs text-muted-foreground">
                      {item.action}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Recent administrative activity */}
        <Panel
          title="Recent administrative activity"
          description="From the audit trail. Every entry is append-only."
          actions={
            <Button variant="ghost" size="sm" asChild>
              <Link href="/admin/audit">
                Audit log <ArrowRight className="ml-1 h-3.5 w-3.5" />
              </Link>
            </Button>
          }
        >
          {!canAnalytics ? (
            <EmptyState
              title="Not available for your role"
              description="Reading the audit trail requires the analytics permission."
              icon={<ShieldCheck className="h-6 w-6" />}
            />
          ) : activity.error ? (
            <ErrorState error={activity.error} onRetry={activity.refetch} />
          ) : activity.loading ? (
            <ul className="divide-y divide-border">
              {Array.from({ length: 4 }).map((_, index) => (
                <li key={index} className="px-4 py-3">
                  <Skeleton className="h-4 w-40" />
                  <Skeleton className="mt-2 h-3 w-52" />
                </li>
              ))}
            </ul>
          ) : (activity.data?.items.length ?? 0) === 0 ? (
            <EmptyState
              title="No administrative actions recorded yet"
              description="Actions taken in the console appear here as they happen."
              icon={<Activity className="h-6 w-6" />}
            />
          ) : (
            <ul className="divide-y divide-border">
              {activity.data!.items.map((entry) => (
                <li key={entry.id} className="flex items-start gap-3 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="text-sm">{humanizeAction(entry.action)}</span>
                      <StatusPill status={entry.outcome} />
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {entry.actor_email ?? "unknown account"}
                      {entry.reason ? ` — ${entry.reason}` : ""}
                    </p>
                  </div>
                  <time className="shrink-0 text-xs text-muted-foreground">
                    {formatRelative(entry.created_at)}
                  </time>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      {/* Growth series */}
      {canAnalytics && (
        <Panel
          title="Platform activity"
          description="Rows created per day, counted in the database."
          actions={
            <div className="flex rounded-md border border-border">
              {RANGES.map((option) => (
                <button
                  key={option.days}
                  type="button"
                  onClick={() => setRangeDays(option.days)}
                  className={cn(
                    "px-2.5 py-1 text-xs transition-colors first:rounded-l-md last:rounded-r-md",
                    rangeDays === option.days
                      ? "bg-[var(--cardamom)]/15 text-foreground"
                      : "text-muted-foreground hover:bg-muted/50",
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          }
        >
          {series.error ? (
            <ErrorState error={series.error} onRetry={series.refetch} />
          ) : series.loading ? (
            <div className="p-4">
              <Skeleton className="h-[260px] w-full" />
            </div>
          ) : chartData.length === 0 ? (
            <EmptyState
              title="No activity in this period"
              description="Nothing was created in the selected range."
              icon={<BarChart3 className="h-6 w-6" />}
            />
          ) : (
            <div className="p-4 pt-2">
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(value: string) =>
                      new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                      })
                    }
                    minTickGap={24}
                  />
                  <YAxis
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    width={36}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                    labelFormatter={(value) =>
                      typeof value === "string"
                        ? new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                          })
                        : value
                    }
                  />
                  <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} iconType="circle" iconSize={8} />
                  <Line
                    type="monotone"
                    dataKey="farmers"
                    name={series.data?.labels.farmers ?? "Farmers"}
                    stroke={SERIES_COLOURS.farmers}
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="traders"
                    name={series.data?.labels.traders ?? "Traders"}
                    stroke={SERIES_COLOURS.traders}
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="bids"
                    name={series.data?.labels.bids ?? "Bids"}
                    stroke={SERIES_COLOURS.bids}
                    strokeWidth={2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="expressions"
                    name={series.data?.labels.expressions ?? "Expressions"}
                    stroke={SERIES_COLOURS.expressions}
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      )}

      {/* Shortcuts to the work queues. */}
      <Panel title="Go to" description="The sections of the console most often needed.">
        <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            { href: "/admin/users", label: "Find an account", hint: "Search by email or name", icon: <Users className="h-4 w-4" />, permission: "users.read" },
            { href: "/admin/verification", label: "Verification queue", hint: "Approve or reject traders", icon: <ShieldCheck className="h-4 w-4" />, permission: "traders.read" },
            { href: "/admin/reports", label: "Reports and disputes", hint: "Investigate what was reported", icon: <LifeBuoy className="h-4 w-4" />, permission: "reports.read" },
            { href: "/admin/announcements", label: "Send an announcement", hint: "Reach everyone or one audience", icon: <Bell className="h-4 w-4" />, permission: "announcements.send" },
            { href: "/admin/audit", label: "Audit trail", hint: "Who did what, and why", icon: <Activity className="h-4 w-4" />, permission: "audit.read" },
            { href: "/admin/health", label: "System health", hint: "Scrapers and market data", icon: <BarChart3 className="h-4 w-4" />, permission: "health.read" },
          ]
            .filter((shortcut) => canAnalytics || shortcut.permission !== "audit.read")
            .map((shortcut) => (
              <Link
                key={shortcut.href}
                href={shortcut.href}
                className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 transition-colors hover:border-[var(--border-strong)] hover:bg-muted/40"
              >
                <span className="text-muted-foreground">{shortcut.icon}</span>
                <span className="min-w-0">
                  <span className="block text-sm">{shortcut.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{shortcut.hint}</span>
                </span>
              </Link>
            ))}
        </div>
      </Panel>
    </>
  );
}
