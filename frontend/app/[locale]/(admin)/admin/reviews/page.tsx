"use client";

/**
 * Console: app reviews & ratings.
 *
 * Everything here reads from the one summary endpoint: a scorecard for the
 * app itself (average, distribution, count) plus the ten most recent
 * comments. Nothing is modelled — a slow day of feedback looks like a slow
 * day, and an empty table is shown as empty rather than padded with zeros.
 */

import * as React from "react";
import { Star } from "lucide-react";

import { adminApi, type ReviewsSummary, type ReviewComment } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  StatTile,
  StatusPill,
  TableSkeleton,
  formatNumber,
  formatRelative,
} from "@/components/admin/primitives";
import { cn } from "@/lib/utils";

const RATING_STARS = [1, 2, 3, 4, 5];

function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-hidden>
      {RATING_STARS.map((n) => (
        <Star
          key={n}
          className={cn(
            "h-3.5 w-3.5",
            n <= value ? "fill-[var(--cardamom)] text-[var(--cardamom)]" : "text-muted-foreground/40",
          )}
        />
      ))}
    </span>
  );
}

export default function AdminReviewsPage() {
  const summary = useAdminResource<ReviewsSummary>((signal) => adminApi.reviewsSummary(), []);

  const data = summary.data;
  const distribution = data?.distribution;
  const peak = distribution ? Math.max(...RATING_STARS.map((n) => distribution[n as 1] ?? 0), 1) : 1;

  return (
    <>
      <AdminPageHeader
        title="App reviews"
        description="What users say about the Spicikles experience itself: the marketplace, the rates, the tools."
        onRefresh={summary.refetch}
        refreshing={summary.refreshing}
      />

      {summary.error && <ErrorState error={summary.error} onRetry={summary.refetch} />}

      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile
          label="Average rating"
          value={data && data.average !== null ? `${data.average} / 5` : "—"}
          hint={data && data.total === 0 ? "No ratings yet" : `Across ${data ? formatNumber(data.total) : "0"} reviews`}
          loading={summary.loading}
        />
        <StatTile
          label="Total reviews"
          value={data ? formatNumber(data.total) : "—"}
          href="/admin/analytics"
          loading={summary.loading}
        />
        <StatTile
          label="Recommenders (4–5★)"
          value={
            data && distribution
              ? `${formatNumber(distribution[4] + distribution[5])}`
              : "—"
          }
          hint={`${data && distribution ? Math.round(((distribution[4] + distribution[5]) / Math.max(data.total, 1)) * 100) : 0}% of all ratings`}
          loading={summary.loading}
        />
      </div>

      {summary.loading && !data ? (
        <div className="rounded-xl border border-border bg-card p-4">
          <TableSkeleton rows={5} columns={2} />
        </div>
      ) : data && data.total === 0 ? (
        <div className="rounded-xl border border-border bg-card">
          <EmptyState
            icon={<Star className="h-6 w-6" />}
            title="No ratings yet"
            description="Once users rate the app from the sidebar's “Rate the app” page, the scorecard appears here."
          />
        </div>
      ) : (
        data &&
        distribution && (
          <React.Fragment>
            <section
              aria-label="Rating distribution"
              className="rounded-xl border border-border bg-card p-4 space-y-3"
            >
              <h2 className="text-sm font-semibold">Rating distribution</h2>
              <div className="space-y-2">
                {[5, 4, 3, 2, 1].map((n) => {
                  const count = distribution[n as 1] ?? 0;
                  return (
                    <div key={n} className="flex items-center gap-3">
                      <Stars value={n} className="w-24 shrink-0" />
                      <div
                        className="h-2 flex-1 rounded bg-muted overflow-hidden"
                        role="img"
                        aria-label={`${count} reviews rated ${n} star${n === 1 ? "" : "s"}`}
                      >
                        <div
                          className="h-full rounded bg-[var(--cardamom)]"
                          style={{ width: `${(count / peak) * 100}%` }}
                        />
                      </div>
                      <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
                        {formatNumber(count)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section aria-label="Recent comments" className="rounded-xl border border-border bg-card">
              <h2 className="text-sm font-semibold px-4 pt-4">Recent comments</h2>
              <div className="mt-2 divide-y divide-border">
                {data.recent.length === 0 && (
                  <EmptyState
                    icon={<Star className="h-6 w-6" />}
                    title="Star-only ratings so far"
                    description="Recent written feedback will appear here as it arrives."
                  />
                )}
                {data.recent.map((item: ReviewComment) => (
                  <article key={item.id} className="flex items-start gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium truncate max-w-[16rem]">
                          {item.user.name || item.user.email}
                        </span>
                        <StatusPill status={item.user.role} className="capitalize" />
                        <span className="text-[11px] text-muted-foreground">
                          rated {formatRelative(item.updated_at)}
                        </span>
                      </div>
                      <p className="text-sm leading-snug text-muted-foreground">
                        {item.comment || "No comment left."}
                      </p>
                    </div>
                    <Stars value={item.overall_rating} />
                  </article>
                ))}
              </div>
            </section>
          </React.Fragment>
        )
      )}
    </>
  );
}
