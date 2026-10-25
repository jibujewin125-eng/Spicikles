"use client";

/**
 * Shared presentational pieces for the administration console.
 *
 * Kept together because they are small and always used in the same contexts: a
 * page header, a status marker, a metric tile, and the three states every list
 * can be in (loading, empty, failed). Having one implementation of each means a
 * permission error looks the same everywhere, and an operator learns the console
 * once.
 *
 * Styling follows the existing Spicikles language — the dark surfaces, the
 * cardamom green for healthy and turmeric for attention — rather than importing
 * a generic dashboard look.
 */

import Link from "next/link";
import type { ReactNode } from "react";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Page header                                                         */
/* ------------------------------------------------------------------ */

export function AdminPageHeader({
  title,
  description,
  actions,
  breadcrumbs,
  onRefresh,
  refreshing,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  breadcrumbs?: { label: string; href?: string }[];
  onRefresh?: () => void;
  refreshing?: boolean;
}) {
  return (
    <header className="space-y-3">
      {breadcrumbs && breadcrumbs.length > 0 && (
        <nav aria-label="Breadcrumb">
          <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            <li>
              <Link href="/admin" className="hover:text-foreground">
                Console
              </Link>
            </li>
            {breadcrumbs.map((crumb, index) => (
              <li key={`${crumb.label}-${index}`} className="flex items-center gap-1">
                <ChevronRight className="h-3 w-3 opacity-50" aria-hidden />
                {crumb.href ? (
                  <Link href={crumb.href} className="hover:text-foreground">
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-foreground">{crumb.label}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight">{title}</h1>
          {description && <div className="text-sm text-muted-foreground">{description}</div>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {onRefresh && (
            <Button
              variant="outline"
              size="sm"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh"
            >
              <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          )}
          {actions}
        </div>
      </div>
    </header>
  );
}

/* ------------------------------------------------------------------ */
/* Status                                                            */
/* ------------------------------------------------------------------ */

const STATUS_STYLES: Record<string, string> = {
  // Healthy / settled
  active: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  approved: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  verified: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  resolved: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  success: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  transacted: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  enabled: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  connected: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  operational: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  fresh: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",
  answered: "bg-[var(--cardamom)]/15 text-[var(--cardamom)] border-[var(--cardamom)]/30",

  // Awaiting attention
  pending: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
  in_review: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
  needs_info: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
  awaiting_info: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
  investigating: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
  open: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
  draft: "bg-muted text-muted-foreground border-border",

  // Stopped / refused
  suspended: "bg-destructive/15 text-destructive border-destructive/30",
  rejected: "bg-destructive/15 text-destructive border-destructive/30",
  declined: "bg-destructive/15 text-destructive border-destructive/30",
  deactivated: "bg-destructive/15 text-destructive border-destructive/30",
  error: "bg-destructive/15 text-destructive border-destructive/30",
  denied: "bg-destructive/15 text-destructive border-destructive/30",
  critical: "bg-destructive/15 text-destructive border-destructive/30",
  emergency: "bg-destructive/15 text-destructive border-destructive/30",
  failure: "bg-destructive/15 text-destructive border-destructive/30",

  // Neutral
  expired: "bg-muted text-muted-foreground border-border",
  closed: "bg-muted text-muted-foreground border-border",
  inactive: "bg-muted text-muted-foreground border-border",
  disabled: "bg-muted text-muted-foreground border-border",
  contacted: "bg-muted text-muted-foreground border-border",
  info: "bg-muted text-muted-foreground border-border",
  normal: "bg-muted text-muted-foreground border-border",
  low: "bg-muted text-muted-foreground border-border",
  high: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
  warning: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
  stale: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
  awaiting: "bg-[var(--turmeric)]/15 text-[var(--turmeric)] border-[var(--turmeric)]/30",
};

export function StatusPill({
  status,
  label,
  className,
}: {
  status: string | null | undefined;
  label?: string;
  className?: string;
}) {
  const key = (status ?? "").toLowerCase();
  const style = STATUS_STYLES[key] ?? "bg-muted text-muted-foreground border-border";
  const text = label ?? (status ? status.replace(/_/g, " ") : "unknown");

  return (
    <span
      title={text}
      className={cn(
        "inline-flex min-w-0 items-center overflow-hidden text-ellipsis whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize",
        style,
        className,
      )}
    >
      {text}
    </span>
  );
}

/**
 * Canonical inline note.
 *
 * Operator guidance that sits adjacent to the control it qualifies — the
 * formerly hand-copied "flex gap-2 rounded-lg border bg-card px-4 py-3
 * text-xs" bars, now one component so the framing stays consistent and the
 * wording is the only thing a page writes.
 */
export function Note({
  children,
  icon,
  tone = "card",
  className,
}: {
  children: ReactNode;
  icon?: ReactNode;
  tone?: "card" | "attention";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-start gap-2 rounded-lg border px-4 py-3 text-xs",
        tone === "attention"
          ? "border-destructive/30 bg-destructive/10 text-foreground"
          : "border-border bg-card text-muted-foreground",
        className,
      )}
    >
      {icon && <span className="mt-0.5 shrink-0" aria-hidden>{icon}</span>}
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/**
 * Severity tone classes for admin surfaces that colour by review severity
 * rather than status. Shared by the attention queue and the announcements
 * editor so their two formerly hand-copied maps stay one palette verbatim.
 */
export const SEVERITY_STYLES: Record<string, string> = {
  critical: "border-destructive/40 bg-destructive/10",
  high: "border-[var(--turmeric)]/40 bg-[var(--turmeric)]/10",
  warning: "border-[var(--turmeric)]/40 bg-[var(--turmeric)]/10",
  info: "border-border bg-background",
  normal: "border-border bg-card",
  low: "border-border bg-card",
};

/* ------------------------------------------------------------------ */
/* Metric tile                                                         */
/* ------------------------------------------------------------------ */

export function StatTile({
  label,
  value,
  hint,
  delta,
  deltaLabel,
  trend,
  href,
  loading,
  icon,
  children,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  /** A real measured change, not a modelled one. Omit when there is no baseline. */
  delta?: number | null;
  deltaLabel?: string;
  /** Which direction is good. Many metrics are neutral; then omit this. */
  trend?: "up-is-good" | "down-is-good";
  href?: string;
  loading?: boolean;
  /** Optional small icon shown before the label (health-style KPI headers). */
  icon?: ReactNode;
  /** Optional extra content below the value (status pills, error notes). */
  children?: ReactNode;
}) {
  if (loading) {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-3 h-7 w-16" />
      </div>
    );
  }

  const showDelta = typeof delta === "number";
  const isGood = trend ? (trend === "up-is-good" ? delta! >= 0 : delta! <= 0) : null;

  const body = (
    <>
      <div className={cn(
        "text-xs font-medium uppercase tracking-wide text-muted-foreground",
        icon && "flex items-center gap-2",
      )}>
        {icon}
        {label}
      </div>
      <div className="mt-2 flex items-baseline gap-2">
        <span className="font-display text-2xl font-semibold tabular-nums">{value}</span>
        {showDelta && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 text-xs font-medium tabular-nums",
              isGood === null
                ? "text-muted-foreground"
                : isGood
                  ? "text-[var(--cardamom)]"
                  : "text-destructive",
            )}
          >
            {delta! >= 0 ? (
              <ArrowUpRight className="h-3 w-3" aria-hidden />
            ) : (
              <ArrowDownRight className="h-3 w-3" aria-hidden />
            )}
            {delta! >= 0 ? "+" : ""}
            {delta!.toLocaleString()}
          </span>
        )}
      </div>
      {(hint || deltaLabel) && (
        <div className="mt-1 text-xs text-muted-foreground">{hint ?? deltaLabel}</div>
      )}
      {children && <div className="mt-1">{children}</div>}
    </>
  );

  const className =
    "block rounded-xl border border-border bg-card p-4 transition-colors" +
    (href ? " hover:border-[var(--border-strong)] hover:bg-muted/40" : "");

  return href ? (
    <Link href={href} className={className}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/* ------------------------------------------------------------------ */
/* List states                                                         */
/* ------------------------------------------------------------------ */

export function TableSkeleton({ rows = 8, columns = 5 }: { rows?: number; columns?: number }) {
  return (
    <div className="divide-y divide-border" aria-hidden>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div key={rowIndex} className="flex items-center gap-4 px-4 py-3">
          {Array.from({ length: columns }).map((__, columnIndex) => (
            <Skeleton
              key={columnIndex}
              className={cn("h-4", columnIndex === 0 ? "w-40" : "w-24", columnIndex > 2 && "hidden lg:block")}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
}: {
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <div className="text-muted-foreground/60">{icon ?? <ShieldAlert className="h-6 w-6" />}</div>
      <div className="text-sm font-medium">{title}</div>
      {description && <div className="max-w-sm text-xs text-muted-foreground">{description}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

/**
 * Failure state for a list or panel.
 *
 * A 403 is rendered differently from a network failure, because the two need
 * different responses from the operator: one means "ask a super administrator",
 * the other means "try again".
 */
export function ErrorState({
  error,
  onRetry,
  title,
}: {
  error: { message?: string; status?: number; code?: string } | null;
  onRetry?: () => void;
  title?: string;
}) {
  const status = error?.status;
  const forbidden = status === 403;
  const offline = error?.message === "BACKEND_OFFLINE";

  const heading = title ?? (forbidden ? "Not permitted" : offline ? "Cannot reach the server" : "Something went wrong");
  const detail = forbidden
    ? "Your administrative role does not include access to this. Ask a super administrator to review your permissions."
    : offline
      ? "The API did not respond. Check that the backend is running, then try again."
      : (error?.message || "The request failed. Try again.");

  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-14 text-center">
      <AlertTriangle
        className={cn("h-6 w-6", forbidden ? "text-destructive" : "text-[var(--turmeric)]")}
        aria-hidden
      />
      <div className="text-sm font-medium">{heading}</div>
      <div className="max-w-md text-xs text-muted-foreground">{detail}</div>
      {onRetry && !forbidden && (
        <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

export function Panel({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border border-border bg-card", className)}>
      {(title || actions) && (
        <div className="flex flex-col gap-2 border-b border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            {title && <h2 className="text-sm font-semibold">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function KeyValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 truncate text-sm">{children}</dd>
    </div>
  );
}

/** Format an instant for display. Returns an em dash for absent values. */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "2-digit" });
}

/** Relative time, coarse on purpose: "3 days ago" beats a false-precision clock. */
export function formatRelative(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  const seconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.round(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.round(months / 12)}y ago`;
}

export function formatNumber(value: number | null | undefined): string {
  if (typeof value !== "number" || Number.isNaN(value)) return "—";
  return value.toLocaleString();
}

export function formatCurrency(value: number | null | undefined, currency = "₹"): string {
  if (typeof value !== "number" || Number.isNaN(value)) return "—";
  return `${currency}${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** A masked identifier for display where the full value is not needed. */
export function shortId(value: string | null | undefined, length = 8): string {
  if (!value) return "—";
  return value.length <= length ? value : `${value.slice(0, length)}…`;
}

/**
 * Turn an audit action identifier into something readable.
 * `trader.verified` becomes `Trader verified`.
 */
export function humanizeAction(action: string): string {
  const [scope, ...rest] = action.split(".");
  const verb = rest.join(" ").replace(/_/g, " ");
  if (!verb) return action.replace(/_/g, " ");
  return `${scope.charAt(0).toUpperCase()}${scope.slice(1)} ${verb}`;
}
