"use client";

/**
 * Everything that is waiting on a decision, on one screen.
 *
 * The list is assembled by the backend from live counts, so an entry appears
 * only when there is genuinely something behind it, and disappears when the
 * count reaches zero. Severity ordering is the backend's, so the most urgent
 * item is always first regardless of how the operator arrived here.
 */

import * as React from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2 } from "lucide-react";

import { adminApi, type AttentionItem } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  Panel,
  SEVERITY_STYLES,
} from "@/components/admin/primitives";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

const SEVERITY_LABEL: Record<string, string> = {
  critical: "Critical",
  high: "Needs attention",
  normal: "Routine",
  low: "Low",
};

/* Tones come from the shared severity palette in primitives (the local
   hand-copied map used to be one of two divergent copies). */
const SEVERITY_STYLE = SEVERITY_STYLES;

export default function AdminAttentionPage() {
  const attention = useAdminResource((signal) => adminApi.getAttention(), []);

  const grouped = React.useMemo(() => {
    const items: AttentionItem[] = attention.data?.items ?? [];
    const order = ["critical", "high", "normal", "low"];
    return order
      .map((severity) => ({
        severity,
        items: items.filter((item) => item.severity === severity),
      }))
      .filter((group) => group.items.length > 0);
  }, [attention.data?.items]);

  return (
    <>
      <AdminPageHeader
        title="Action required"
        description="Assembled from live counts. An entry disappears when the underlying work is done."
        onRefresh={attention.refetch}
        refreshing={attention.refreshing}
      />

      {attention.error ? (
        <Panel>
          <ErrorState error={attention.error} onRetry={attention.refetch} />
        </Panel>
      ) : attention.loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div key={index} className="rounded-xl border border-border bg-card p-4">
              <Skeleton className="h-5 w-56 max-w-full" />
              <Skeleton className="mt-2 h-3 w-80 max-w-full" />
            </div>
          ))}
        </div>
      ) : grouped.length === 0 ? (
        <Panel>
          <EmptyState
            title="Nothing needs a decision"
            description="No verification backlog, no unresolved reports, and market data is current."
            icon={<CheckCircle2 className="h-6 w-6 text-[var(--cardamom)]" />}
          />
        </Panel>
      ) : (
        <div className="space-y-6">
          {grouped.map((group) => (
            <section key={group.severity} aria-label={SEVERITY_LABEL[group.severity]}>
              <h2 className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                {group.severity === "critical" || group.severity === "high" ? (
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                ) : null}
                {SEVERITY_LABEL[group.severity] ?? group.severity}
                <span className="tabular-nums">({group.items.length})</span>
              </h2>

              <ul className="space-y-2">
                {group.items.map((item) => (
                  <li key={item.id}>
                    <div
                      className={cn(
                        "flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3",
                        SEVERITY_STYLE[item.severity] ?? "border-border bg-card",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{item.title}</span>
                          {typeof item.count === "number" && (
                            <span className="rounded-full border border-border bg-background/60 px-2 text-[11px] tabular-nums">
                              {item.count.toLocaleString()}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{item.description}</p>
                      </div>
                      <Link
                        href={item.href}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs transition-colors hover:border-[var(--border-strong)]"
                      >
                        {item.action}
                        <ArrowRight className="h-3 w-3" aria-hidden />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {attention.data?.generated_at && (
            <p className="text-xs text-muted-foreground">
              Counted at{" "}
              {new Date(attention.data.generated_at).toLocaleTimeString(undefined, {
                hour: "2-digit",
                minute: "2-digit",
              })}
              .
            </p>
          )}
        </div>
      )}
    </>
  );
}
