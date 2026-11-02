"use client";

/**
 * Audit log.
 *
 * The trail is append-only, enforced in the database by a trigger rather than
 * only by convention, so what is shown here is what happened. Filters cover the
 * questions a reviewer actually asks — who, what kind of thing, what outcome,
 * when — and every filter is in the URL so a specific view can be handed to
 * someone else.
 *
 * Each row can be expanded to show the recorded before and after state. Those
 * values were redacted on the way in: secrets are removed and location fields
 * are never stored, so opening a row cannot leak a farmer's coordinates.
 */

import * as React from "react";
import { ChevronDown, Download, ScrollText } from "lucide-react";

import { adminApi, type AuditEntry } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useQueryState } from "@/components/admin/useQueryState";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { DateRangeFilter, FilterBar, SearchFilter, SelectFilter } from "@/components/admin/filters";
import {
  AdminPageHeader,
  StatusPill,
  formatDateTime,
  formatRelative,
  humanizeAction,
} from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const OUTCOME_OPTIONS = [
  { value: "success", label: "Succeeded" },
  { value: "failure", label: "Failed" },
  { value: "denied", label: "Refused" },
];

const ENTITY_OPTIONS = [
  { value: "user", label: "Account" },
  { value: "trader", label: "Trader" },
  { value: "trader_bid", label: "Listing" },
  { value: "bid_expression", label: "Expression of interest" },
  { value: "content_report", label: "Report" },
  { value: "platform_setting", label: "Setting" },
  { value: "feature_flag", label: "Feature flag" },
  { value: "emergency_control", label: "Emergency control" },
  { value: "announcement", label: "Announcement" },
  { value: "admin_assignment", label: "Administrative role" },
];

const PAGE_SIZE = 50;

/** Renders a recorded state object, or says plainly that none was captured. */
function StateBlock({ title, value }: { title: string; value: Record<string, unknown> | null }) {
  const entries = value ? Object.entries(value) : [];
  return (
    <div className="min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </div>
      {entries.length === 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">Nothing recorded.</p>
      ) : (
        <dl className="mt-1 space-y-0.5">
          {entries.map(([key, raw]) => (
            <div key={key} className="flex gap-2 text-xs">
              <dt className="shrink-0 text-muted-foreground">{key.replace(/_/g, " ")}</dt>
              <dd className="min-w-0 break-words font-mono">
                {raw === null || raw === undefined
                  ? "—"
                  : typeof raw === "object"
                    ? JSON.stringify(raw)
                    : String(raw)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export default function AdminAuditPage() {
  const query = useQueryState();

  const action = query.get("action");
  const actor = query.get("actor");
  const entityType = query.get("entity_type");
  const outcome = query.get("outcome");
  const dateFrom = query.get("date_from");
  const dateTo = query.get("date_to");
  const page = query.getNumber("page", 1);

  const [expanded, setExpanded] = React.useState<string | null>(null);

  const entries = useAdminResource(
    (signal) =>
      adminApi.listAudit({
        action: action || undefined,
        actor: actor || undefined,
        entity_type: entityType || undefined,
        outcome: (outcome as "success" | "failure" | "denied") || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
        page,
        page_size: PAGE_SIZE,
      }),
    [action, actor, entityType, outcome, dateFrom, dateTo, page],
  );

  const actions = useAdminResource((signal) => adminApi.listAuditActions(), []);

  const columns: Column<AuditEntry>[] = [
    {
      key: "created_at",
      header: "When",
      render: (entry) => (
        <div className="min-w-0">
          <div className="text-xs">{formatRelative(entry.created_at)}</div>
          <div className="text-[11px] text-muted-foreground">{formatDateTime(entry.created_at)}</div>
        </div>
      ),
    },
    {
      key: "action",
      header: "Action",
      render: (entry) => (
        <div className="min-w-0">
          <div className="truncate text-sm">{humanizeAction(entry.action)}</div>
          <div className="truncate font-mono text-[11px] text-muted-foreground">{entry.action}</div>
        </div>
      ),
    },
    {
      key: "actor",
      header: "By",
      render: (entry) => (
        <div className="min-w-0">
          <div className="truncate text-sm">{entry.actor_email ?? "system"}</div>
          {entry.actor_role && (
            <div className="truncate text-[11px] capitalize text-muted-foreground">
              {entry.actor_role.replace(/_/g, " ")}
            </div>
          )}
        </div>
      ),
    },
    {
      key: "outcome",
      header: "Outcome",
      render: (entry) => (
        <div className="flex items-center gap-2">
          <StatusPill status={entry.outcome} />
          {(entry.before_state || entry.after_state || entry.reason) && (
            <button
              type="button"
              aria-label="Show detail"
              aria-expanded={expanded === entry.id}
              onClick={(event) => {
                event.stopPropagation();
                setExpanded(expanded === entry.id ? null : entry.id);
              }}
              className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <ChevronDown
                className={cn("h-3.5 w-3.5 transition-transform", expanded === entry.id && "rotate-180")}
              />
            </button>
          )}
        </div>
      ),
    },
    {
      key: "reason",
      header: "Reason",
      secondary: true,
      render: (entry) => (
        <span className="line-clamp-2 max-w-[32ch] text-xs text-muted-foreground">
          {entry.reason ?? "—"}
        </span>
      ),
    },
    {
      key: "entity",
      header: "Subject",
      secondary: true,
      render: (entry) => (
        <span className="font-mono text-[11px] text-muted-foreground">
          {entry.entity_type ? `${entry.entity_type}` : "—"}
        </span>
      ),
    },
  ];

  const activeFilterCount = [action, actor, entityType, outcome, dateFrom || dateTo].filter(Boolean).length;

  return (
    <>
      <AdminPageHeader
        title="Audit log"
        description="Append-only. Records cannot be edited or deleted once written — enforced by a database trigger, not by convention."
        onRefresh={entries.refetch}
        refreshing={entries.refreshing}
        actions={
          <Button variant="outline" size="sm" asChild>
            <a
              href={adminApi.auditExportUrl({
                action: action || undefined,
                actor: actor || undefined,
                entity_type: entityType || undefined,
                outcome: (outcome as "success" | "failure" | "denied") || undefined,
                date_from: dateFrom || undefined,
                date_to: dateTo || undefined,
              })}
              download
            >
              <Download className="mr-1.5 h-3.5 w-3.5" />
              Export CSV
            </a>
          </Button>
        }
      />

      <DataTable<AuditEntry>
        columns={columns}
        rows={entries.data?.items}
        rowKey={(entry) => entry.id}
        loading={entries.loading}
        refreshing={entries.refreshing}
        error={entries.error}
        onRetry={entries.refetch}
        emptyTitle={activeFilterCount > 0 ? "No audit entries match these filters" : "No audit entries yet"}
        emptyDescription={
          activeFilterCount > 0
            ? "Try widening the date range or clearing a filter."
            : "Administrative actions appear here as they happen."
        }
        caption="Audit log"
        toolbar={
          <FilterBar
            activeCount={activeFilterCount}
            onClear={() => query.clear(["action", "actor", "entity_type", "outcome", "date_from", "date_to"])}
          >
            <SearchFilter
              value={actor}
              onChange={(next) => query.patch({ actor: next, page: null })}
              placeholder="Operator email…"
              className="w-full sm:w-64"
            />
            <SelectFilter
              label="Action"
              value={action}
              options={(actions.data?.actions ?? []).map((value) => ({ value, label: value }))}
              allLabel="Any action"
              onChange={(next) => query.patch({ action: next, page: null })}
              className="w-full sm:w-56"
            />
            <SelectFilter
              label="Subject type"
              value={entityType}
              options={ENTITY_OPTIONS}
              allLabel="Any subject"
              onChange={(next) => query.patch({ entity_type: next, page: null })}
              className="w-full sm:w-48"
            />
            <SelectFilter
              label="Outcome"
              value={outcome}
              options={OUTCOME_OPTIONS}
              allLabel="Any outcome"
              onChange={(next) => query.patch({ outcome: next, page: null })}
              className="w-full sm:w-40"
            />
            <DateRangeFilter
              from={dateFrom}
              to={dateTo}
              onChange={({ from, to }) => query.patch({ date_from: from, date_to: to, page: null })}
            />
          </FilterBar>
        }
        pagination={
          entries.data
            ? {
                page: entries.data.page,
                pageSize: entries.data.page_size,
                total: entries.data.total,
                totalPages: entries.data.total_pages,
                onPageChange: (next) => query.patch({ page: next }, { push: true }),
              }
            : undefined
        }
      />

      {/* Expanded detail is rendered outside the table so it can wrap freely. */}
      {expanded && (
        <ExpandedEntry
          entry={entries.data?.items.find((item) => item.id === expanded) ?? null}
          onClose={() => setExpanded(null)}
        />
      )}

      {entries.data && entries.data.total > 0 && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ScrollText className="h-3.5 w-3.5" aria-hidden />
          {entries.data.total.toLocaleString()} entries recorded. Exports respect the filters above.
        </p>
      )}
    </>
  );
}

function ExpandedEntry({ entry, onClose }: { entry: AuditEntry | null; onClose: () => void }) {
  if (!entry) return null;
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{humanizeAction(entry.action)}</h2>
          <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
            {entry.action} · {entry.outcome}
            {entry.request_id ? ` · request ${entry.request_id.slice(0, 8)}` : ""}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      {entry.reason && (
        <p className="mt-3 rounded-lg border border-border bg-background px-3 py-2 text-xs">
          <span className="text-muted-foreground">Reason: </span>
          {entry.reason}
        </p>
      )}

      <div className="mt-4 grid gap-5 lg:grid-cols-2">
        <StateBlock title="Before" value={entry.before_state} />
        <StateBlock title="After" value={entry.after_state} />
      </div>

      <p className="mt-4 text-[11px] text-muted-foreground">
        Recorded values are redacted before storage: secrets are removed and location fields are
        never written to the audit trail.
      </p>
    </div>
  );
}
