"use client";

/**
 * Analytics.
 *
 * Built from aggregates the database computes, never from rows pulled into the
 * browser. Where a figure would need data the platform does not collect, the page
 * says so instead of presenting an estimate — for example there is no settlement
 * or revenue record in this system, so no revenue is shown.
 */

import * as React from "react";
import {
  Bar,
  BarChart,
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
import {
  AdminPageHeader,
  ErrorState,
  EmptyState,
  Panel,
  StatTile,
  formatNumber,
} from "@/components/admin/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const SERIES_COLOURS: Record<string, string> = {
  farmers: "var(--cardamom)",
  traders: "#38bdf8",
  bids: "var(--turmeric)",
  expressions: "#a78bfa",
};

const RANGES = [
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
  { days: 180, label: "180 days" },
  { days: 365, label: "1 year" },
];

export default function AdminAnalyticsPage() {
  const [rangeDays, setRangeDays] = React.useState(90);

  const series = useAdminResource((signal) => adminApi.getActivitySeries(rangeDays), [rangeDays]);
  const stats = useAdminResource((signal) => adminApi.getStats(), []);
  const categories = useAdminResource((signal) => adminApi.marketplaceCategories(), []);
  const zones = useAdminResource((signal) => adminApi.listZones(), []);

  const chartData = React.useMemo(() => {
    const source = series.data;
    if (!source) return [];
    return source.days.map((day, index) => {
      const point: Record<string, string | number> = { day };
      for (const key of Object.keys(source.series) as (keyof typeof source.series)[]) {
        point[key] = source.series[key][index] ?? 0;
      }
      return point;
    });
  }, [series.data]);

  const totals = React.useMemo(() => {
    if (!series.data) return null;
    const { farmers, traders, bids, expressions } = series.data.series;
    const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
    return {
      farmers: sum(farmers),
      traders: sum(traders),
      bids: sum(bids),
      expressions: sum(expressions),
    };
  }, [series.data]);

  const commodityData = React.useMemo(
    () =>
      (categories.data?.categories ?? []).map((entry) => ({
        commodity: entry.commodity.replace(/_/g, " "),
        listings: entry.bid_count,
      })),
    [categories.data],
  );

  const zoneData = React.useMemo(
    () => (zones.data?.zones ?? []).slice(0, 12).map((entry) => ({ zone: entry.zone, traders: entry.count })),
    [zones.data],
  );

  const deltas = stats.data?.deltas;

  return (
    <>
      <AdminPageHeader
        title="Analytics"
        description="Counts and movement derived from stored records. No forecasts, and nothing modelled."
        onRefresh={() => {
          series.refetch();
          stats.refetch();
          categories.refetch();
          zones.refetch();
        }}
        refreshing={series.refreshing || stats.refreshing}
        actions={
          <div className="flex rounded-md border border-border">
            {RANGES.map((option) => (
              <button
                key={option.days}
                type="button"
                onClick={() => setRangeDays(option.days)}
                className={cn(
                  "px-2.5 py-1.5 text-xs transition-colors first:rounded-l-md last:rounded-r-md",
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
      />

      <section aria-label="Activity in the selected range" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Farmers registered"
          value={formatNumber(totals?.farmers)}
          hint={`In the last ${rangeDays} days`}
          loading={series.loading}
        />
        <StatTile
          label="Traders registered"
          value={formatNumber(totals?.traders)}
          hint={`In the last ${rangeDays} days`}
          loading={series.loading}
        />
        <StatTile
          label="Listings published"
          value={formatNumber(totals?.bids)}
          hint={`In the last ${rangeDays} days`}
          loading={series.loading}
        />
        <StatTile
          label="Expressions of interest"
          value={formatNumber(totals?.expressions)}
          hint={`In the last ${rangeDays} days`}
          loading={series.loading}
        />
      </section>

      <Panel
        title="Daily activity"
        description="Rows created per day, bucketed in the database. Gaps are genuine zeros, not missing data."
      >
        {series.error ? (
          <ErrorState error={series.error} onRetry={series.refetch} />
        ) : series.loading ? (
          <div className="p-4">
            <Skeleton className="h-[300px] w-full" />
          </div>
        ) : chartData.length === 0 ? (
          <EmptyState title="No activity recorded" />
        ) : (
          <div className="p-4 pt-2">
            <ResponsiveContainer width="100%" height={320}>
              <LineChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={32}
                  tickFormatter={(value: string) =>
                    new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })
                  }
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
                          year: "numeric",
                        })
                      : value
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12, paddingTop: 10 }} iconType="circle" iconSize={8} />
                {(
                  ["farmers", "traders", "bids", "expressions"] as const
                ).map((key) => (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    name={series.data?.labels[key] ?? key}
                    stroke={SERIES_COLOURS[key]}
                    strokeWidth={2}
                    dot={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel
          title="Listings by commodity"
          description={categories.data?.note ?? "Live listing counts per spice."}
        >
          {categories.error ? (
            <ErrorState error={categories.error} onRetry={categories.refetch} />
          ) : categories.loading ? (
            <div className="p-4">
              <Skeleton className="h-[240px] w-full" />
            </div>
          ) : commodityData.length === 0 ? (
            <EmptyState title="No listings exist yet" />
          ) : (
            <div className="p-4 pt-2">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={commodityData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="commodity"
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={110}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="listings" name="Listings" fill="var(--cardamom)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>

        <Panel title="Traders by zone" description="The twelve busiest zones by registered trader count.">
          {zones.error ? (
            <ErrorState error={zones.error} onRetry={zones.refetch} />
          ) : zones.loading ? (
            <div className="p-4">
              <Skeleton className="h-[240px] w-full" />
            </div>
          ) : zoneData.length === 0 ? (
            <EmptyState
              title="No zones recorded"
              description="Traders have not supplied a zone on their profiles yet."
            />
          ) : (
            <div className="p-4 pt-2">
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={zoneData} layout="vertical" margin={{ left: 8, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="zone"
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    width={110}
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--card))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: 12,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="traders" name="Traders" fill="var(--turmeric)" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Panel>
      </div>

      <Panel
        title="Period comparison"
        description={`The last ${deltas?.window_days ?? 7} days against the running total.`}
      >
        {stats.error ? (
          <ErrorState error={stats.error} onRetry={stats.refetch} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className="px-4 py-2 font-medium">Measure</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">Last {deltas?.window_days ?? 7} days</th>
                  <th scope="col" className="px-4 py-2 text-right font-medium">All time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {[
                  { label: "New accounts", recent: deltas?.new_users, total: stats.data?.total_users },
                  { label: "New farmers", recent: deltas?.new_farmers, total: stats.data?.active_farmers },
                  { label: "New traders", recent: deltas?.new_traders, total: stats.data?.active_traders },
                  { label: "New listings", recent: deltas?.new_bids, total: stats.data?.active_bids },
                  { label: "New expressions of interest", recent: deltas?.new_expressions, total: stats.data?.open_expressions },
                  { label: "Traders approved", recent: deltas?.traders_verified, total: stats.data?.verified_traders },
                ].map((row) => (
                  <tr key={row.label}>
                    <td className="px-4 py-2">{row.label}</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {formatNumber(row.recent)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums text-muted-foreground">
                      {formatNumber(row.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <div className="rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">Not shown, and why</p>
        <p className="mt-1">
          Revenue, settlement and refund reporting is absent because this platform records no
          payments: the payment module is not registered in the application and there is no
          transaction or settlement table. Presenting those figures would mean inventing them.
        </p>
      </div>
    </>
  );
}
