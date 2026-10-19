"use client";

/**
 * Support inbox: tickets filed from the floating help widget.
 *
 * Most of these arrive from people who could not sign in, so the contact email
 * is the primary identity on every row — there is rarely an account behind it.
 * The summary counts are read separately from the list so they stay accurate
 * whether or not a filter is applied.
 */

import * as React from "react";
import { useRouter } from "next/navigation";

import { adminApi, SUPPORT_TOPIC_LABELS, type SupportStatus, type SupportTicketSummary } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useQueryState } from "@/components/admin/useQueryState";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/admin/filters";
import {
  AdminPageHeader,
  StatTile,
  StatusPill,
  formatNumber,
  formatRelative,
} from "@/components/admin/primitives";
import { cn } from "@/lib/utils";

const STATUS_OPTIONS: { value: SupportStatus; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "answered", label: "Answered" },
  { value: "closed", label: "Closed" },
];

const PAGE_SIZE = 25;

export default function AdminSupportInboxPage() {
  const router = useRouter();
  const query = useQueryState();

  const status = query.get("status") as SupportStatus | "";
  const search = query.get("search") ?? "";
  const page = query.getNumber("page", 1);

  const tickets = useAdminResource(
    (signal) =>
      adminApi.listSupportTickets({
        status: status || undefined,
        search: search || undefined,
        page,
        page_size: PAGE_SIZE,
      }),
    [status, search, page],
  );

  const summary = useAdminResource((signal) => adminApi.supportSummary(), []);

  const columns: Column<SupportTicketSummary>[] = [
    {
      key: "updated_at",
      header: "Updated",
      render: (ticket) => (
        <div className="min-w-0">
          <div className="text-xs">{formatRelative(ticket.updated_at)}</div>
          <div className="text-[11px] text-muted-foreground">filed {formatRelative(ticket.created_at)}</div>
        </div>
      ),
    },
    {
      key: "contact_email",
      header: "Contact",
      render: (ticket) => (
        <div className="min-w-0">
          <div className="truncate text-xs">{ticket.contact_email}</div>
          <div
            className={cn(
              "text-[11px]",
              ticket.linked ? "text-[var(--cardamom)]" : "text-muted-foreground",
            )}
          >
            {ticket.linked ? "linked account" : "anonymous"}
          </div>
        </div>
      ),
    },
    {
      key: "topic",
      header: "Topic",
      render: (ticket) => (
        <span className="text-sm leading-snug">{SUPPORT_TOPIC_LABELS[ticket.topic] ?? ticket.topic}</span>
      ),
    },
    {
      key: "message",
      header: "Message",
      render: (ticket) => (
        <span className="line-clamp-2 max-w-[46ch] text-xs text-muted-foreground">{ticket.message}</span>
      ),
    },
    {
      key: "replies_count",
      header: "Replies",
      secondary: true,
      render: (ticket) => <span className="text-xs">{ticket.replies_count}</span>,
    },
    {
      key: "status",
      header: "Status",
      render: (ticket) => <StatusPill status={ticket.status} />,
    },
  ];

  const outstanding =
    (summary.data?.by_status.open ?? 0);
  const activeFilterCount = [status, search].filter(Boolean).length;

  return (
    <>
      <AdminPageHeader
        title="Support inbox"
        description="Messages sent by farmers and traders from the help widget. Email replies reach the contact address when delivery is configured; every reply is also readable in the widget after a 2FA proof."
        onRefresh={() => {
          tickets.refetch();
          summary.refetch();
        }}
        refreshing={tickets.refreshing}
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <StatTile
          label="Open"
          value={formatNumber(outstanding)}
          hint="No reply sent yet"
          trend="down-is-good"
          loading={summary.loading}
        />
        <StatTile
          label="Answered"
          value={formatNumber(summary.data?.by_status.answered)}
          hint="A reply is waiting on the user"
          loading={summary.loading}
        />
        <StatTile
          label="Closed"
          value={formatNumber(summary.data?.by_status.closed)}
          hint="Handled and settled"
          loading={summary.loading}
        />
      </section>

      <DataTable<SupportTicketSummary>
        columns={columns}
        rows={tickets.data?.items}
        rowKey={(ticket) => ticket.id}
        loading={tickets.loading}
        refreshing={tickets.refreshing}
        error={tickets.error}
        onRetry={tickets.refetch}
        onRowClick={(ticket) => router.push(`/admin/support/${ticket.id}`)}
        emptyTitle={activeFilterCount > 0 ? "No tickets match these filters" : "No support tickets yet"}
        emptyDescription={
          activeFilterCount > 0
            ? "Try a different status, or clear the filters."
            : "Messages sent from the floating help widget appear here."
        }
        caption="Support tickets"
        toolbar={
          <FilterBar
            activeCount={activeFilterCount}
            onClear={() => query.clear(["status", "search"])}
          >
            <SearchFilter
              value={search}
              onChange={(next) => query.patch({ search: next || null, page: null })}
              placeholder="Search by contact email…"
              className="w-full sm:w-64"
            />
            <SelectFilter
              label="Status"
              value={status}
              options={STATUS_OPTIONS}
              allLabel="Any status"
              onChange={(next) => query.patch({ status: next, page: null })}
              className="w-full sm:w-44"
            />
          </FilterBar>
        }
        pagination={
          tickets.data
            ? {
                page: tickets.data.page,
                pageSize: tickets.data.page_size,
                total: tickets.data.total,
                totalPages: tickets.data.total_pages,
                onPageChange: (next) => query.patch({ page: next }, { push: true }),
              }
            : undefined
        }
      />
    </>
  );
}
