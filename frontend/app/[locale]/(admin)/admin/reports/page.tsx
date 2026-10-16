"use client";

/**
 * Reports and disputes.
 *
 * The summary counts are read separately from the list so they stay accurate
 * whether or not a filter is applied — an operator needs to know how much is
 * outstanding, not how much matches what they are currently looking at.
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { BadgeCheck } from "lucide-react";

import { adminApi, type AdminReport, type ReportStatus } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useQueryState } from "@/components/admin/useQueryState";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { FilterBar, SelectFilter } from "@/components/admin/filters";
import {
  AdminPageHeader,
  StatTile,
  StatusPill,
  formatNumber,
  formatRelative,
} from "@/components/admin/primitives";

const STATUS_OPTIONS: { value: ReportStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "investigating", label: "Investigating" },
  { value: "awaiting_info", label: "Awaiting information" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

const SEVERITY_OPTIONS = [
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "normal", label: "Normal" },
  { value: "low", label: "Low" },
];

const CATEGORY_OPTIONS = [
  { value: "harassment", label: "Harassment" },
  { value: "spam", label: "Spam" },
  { value: "fraud", label: "Fraud" },
  { value: "misleading_listing", label: "Misleading listing" },
  { value: "inappropriate_content", label: "Inappropriate content" },
  { value: "other", label: "Other" },
];

const PAGE_SIZE = 25;

export default function AdminReportsPage() {
  const router = useRouter();
  const query = useQueryState();

  const status = query.get("status") as ReportStatus | "";
  const severity = query.get("severity");
  const category = query.get("category");
  const mine = query.getBool("assigned_to_me");
  const page = query.getNumber("page", 1);

  const reports = useAdminResource(
    (signal) =>
      adminApi.listReports({
        status: status || undefined,
        severity: (severity as "low" | "normal" | "high" | "critical") || undefined,
        category: category || undefined,
        assigned_to_me: mine || undefined,
        page,
        page_size: PAGE_SIZE,
      }),
    [status, severity, category, mine, page],
  );

  const summary = useAdminResource((signal) => adminApi.reportsSummary(), []);

  const columns: Column<AdminReport>[] = [
    {
      key: "created_at",
      header: "Reported",
      render: (report) => (
        <div className="min-w-0">
          <div className="text-xs">{formatRelative(report.created_at)}</div>
          <div className="text-[11px] text-muted-foreground">
            {report.reporter?.email ?? "reporter unavailable"}
          </div>
        </div>
      ),
    },
    {
      key: "category",
      header: "Category",
      render: (report) => (
        <span className="text-sm capitalize">{report.category.replace(/_/g, " ")}</span>
      ),
    },
    {
      key: "description",
      header: "Details",
      render: (report) => (
        <span className="line-clamp-2 max-w-[40ch] text-xs text-muted-foreground">
          {report.description}
        </span>
      ),
    },
    {
      key: "subject",
      header: "About",
      secondary: true,
      render: (report) => (
        <span className="text-xs capitalize text-muted-foreground">
          {report.subject_type.replace(/_/g, " ")}
        </span>
      ),
    },
    {
      key: "severity",
      header: "Severity",
      render: (report) => <StatusPill status={report.severity} />,
    },
    {
      key: "status",
      header: "Status",
      render: (report) => <StatusPill status={report.status} />,
    },
    {
      key: "assigned_to",
      header: "Owner",
      secondary: true,
      render: (report) =>
        report.assigned_to ? (
          <span className="truncate text-xs">{report.assigned_to.email}</span>
        ) : (
          <span className="text-xs text-muted-foreground">Unassigned</span>
        ),
    },
  ];

  const openTotal =
    (summary.data?.by_status.open ?? 0) +
    (summary.data?.by_status.investigating ?? 0) +
    (summary.data?.by_status.awaiting_info ?? 0);

  const activeFilterCount = [status, severity, category, mine ? "1" : ""].filter(Boolean).length;

  return (
    <>
      <AdminPageHeader
        title="Reports and disputes"
        description="What users have reported. Each report is a record with a status and an owner."
        onRefresh={() => {
          reports.refetch();
          summary.refetch();
        }}
        refreshing={reports.refreshing}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Outstanding"
          value={formatNumber(openTotal)}
          hint="Open, investigating or awaiting information"
          trend="down-is-good"
          loading={summary.loading}
        />
        <StatTile
          label="Critical open"
          value={formatNumber(summary.data?.open_by_severity.critical)}
          hint="Highest severity, not yet resolved"
          trend="down-is-good"
          loading={summary.loading}
        />
        <StatTile
          label="High open"
          value={formatNumber(summary.data?.open_by_severity.high)}
          hint="Needs attention"
          trend="down-is-good"
          loading={summary.loading}
        />
        <StatTile
          label="Resolved"
          value={formatNumber(summary.data?.by_status.resolved)}
          hint="Closed with a recorded resolution"
          loading={summary.loading}
        />
      </section>

      <DataTable<AdminReport>
        columns={columns}
        rows={reports.data?.items}
        rowKey={(report) => report.id}
        loading={reports.loading}
        refreshing={reports.refreshing}
        error={reports.error}
        onRetry={reports.refetch}
        onRowClick={(report) => router.push(`/admin/reports/${report.id}`)}
        emptyTitle={activeFilterCount > 0 ? "No reports match these filters" : "No reports have been filed"}
        emptyDescription={
          activeFilterCount > 0
            ? "Try a different status, or clear the filters."
            : "Reports filed by users appear here."
        }
        caption="Content reports"
        toolbar={
          <FilterBar
            activeCount={activeFilterCount}
            onClear={() => query.clear(["status", "severity", "category", "assigned_to_me"])}
          >
            <SelectFilter
              label="Status"
              value={status}
              options={STATUS_OPTIONS}
              allLabel="Any status"
              onChange={(next) => query.patch({ status: next, page: null })}
              className="w-full sm:w-52"
            />
            <SelectFilter
              label="Severity"
              value={severity}
              options={SEVERITY_OPTIONS}
              allLabel="Any severity"
              onChange={(next) => query.patch({ severity: next, page: null })}
              className="w-full sm:w-40"
            />
            <SelectFilter
              label="Category"
              value={category}
              options={CATEGORY_OPTIONS}
              allLabel="Any category"
              onChange={(next) => query.patch({ category: next, page: null })}
              className="w-full sm:w-52"
            />
            <button
              type="button"
              onClick={() => query.patch({ assigned_to_me: mine ? null : "true", page: null })}
              className={
                "inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-xs transition-colors " +
                (mine
                  ? "border-[var(--cardamom)]/40 bg-[var(--cardamom)]/15"
                  : "border-border text-muted-foreground hover:bg-muted/50")
              }
              aria-pressed={mine}
            >
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
              Assigned to me
            </button>
          </FilterBar>
        }
        pagination={
          reports.data
            ? {
                page: reports.data.page,
                pageSize: reports.data.page_size,
                total: reports.data.total,
                totalPages: reports.data.total_pages,
                onPageChange: (next) => query.patch({ page: next }, { push: true }),
              }
            : undefined
        }
      />
    </>
  );
}
