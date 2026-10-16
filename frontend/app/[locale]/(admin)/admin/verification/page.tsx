"use client";

/**
 * Trader verification queue.
 *
 * The default view is the work that needs doing — traders who have not been
 * approved — because a queue screen that opens on "everything" makes the
 * operator find the work themselves. Status, zone and search are all in the
 * URL, so a reviewer can send a colleague the exact list they are looking at.
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { Clock, ShieldCheck, Store } from "lucide-react";

import { adminApi, type AdminTrader, type VerificationStatus } from "@/lib/admin";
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

const STATUS_OPTIONS: { value: VerificationStatus; label: string }[] = [
  { value: "pending", label: "Pending review" },
  { value: "in_review", label: "In review" },
  { value: "needs_info", label: "Awaiting information" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

const PAGE_SIZE = 25;

export default function AdminVerificationPage() {
  const router = useRouter();
  const query = useQueryState();

  const search = query.get("search");
  const status = query.get("verification_status") as VerificationStatus | "";
  const zone = query.get("zone");
  const sort = query.get("sort", "created_at");
  const order = query.get("order", "desc") as "asc" | "desc";
  const page = query.getNumber("page", 1);

  const traders = useAdminResource(
    (signal) =>
      adminApi.listTraders({
        search: search || undefined,
        verification_status: status || undefined,
        zone: zone || undefined,
        sort: sort as "created_at" | "store_name" | "zone",
        order,
        page,
        page_size: PAGE_SIZE,
      }),
    [search, status, zone, sort, order, page],
  );

  const zones = useAdminResource((signal) => adminApi.listZones(), []);

  // Counts that tell the operator how much work is waiting, read separately so
  // they stay accurate regardless of the filters currently applied.
  const pending = useAdminResource(
    (signal) => adminApi.listTraders({ verification_status: "pending", page_size: 1 }),
    [],
  );
  const needsInfo = useAdminResource(
    (signal) => adminApi.listTraders({ verification_status: "needs_info", page_size: 1 }),
    [],
  );
  const approved = useAdminResource(
    (signal) => adminApi.listTraders({ verification_status: "approved", page_size: 1 }),
    [],
  );

  const columns: Column<AdminTrader>[] = [
    {
      key: "store_name",
      header: "Trader",
      sortable: true,
      render: (trader) => (
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">
            {trader.store_name || "Unnamed store"}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {trader.account?.email ?? "account unavailable"}
          </div>
        </div>
      ),
    },
    {
      key: "verification_status",
      header: "Verification",
      render: (trader) => (
        <div className="space-y-1">
          <StatusPill status={trader.verification_status} />
          {trader.verification_note && (
            <p className="max-w-[22ch] truncate text-[11px] text-muted-foreground">
              {trader.verification_note}
            </p>
          )}
        </div>
      ),
    },
    {
      key: "account_status",
      header: "Account",
      secondary: true,
      render: (trader) => {
        if (trader.account?.suspended) return <StatusPill status="suspended" />;
        if (trader.account && !trader.account.is_active) return <StatusPill status="deactivated" />;
        return <StatusPill status="active" label="Active" />;
      },
    },
    {
      key: "zone",
      header: "Zone",
      sortable: true,
      secondary: true,
      render: (trader) => (
        <span className="text-sm">{trader.zone || <span className="text-muted-foreground">—</span>}</span>
      ),
    },
    {
      key: "business_type",
      header: "Business",
      secondary: true,
      render: (trader) => (
        <span className="text-sm capitalize">
          {trader.business_type?.replace(/_/g, " ") ?? <span className="text-muted-foreground">—</span>}
        </span>
      ),
    },
    {
      key: "created_at",
      header: "Registered",
      sortable: true,
      secondary: true,
      render: (trader) => (
        <span className="text-xs text-muted-foreground">
          {formatRelative(trader.account?.created_at ?? trader.created_at)}
        </span>
      ),
    },
  ];

  const activeFilterCount = [search, status, zone].filter(Boolean).length;
  const pendingCount = pending.data?.total;

  return (
    <>
      <AdminPageHeader
        title="Trader verification"
        description="Traders cannot publish a listing until a decision has been recorded here."
        onRefresh={() => {
          traders.refetch();
          pending.refetch();
          needsInfo.refetch();
          approved.refetch();
        }}
        refreshing={traders.refreshing}
      />

      <section aria-label="Verification queue totals" className="grid gap-3 sm:grid-cols-3">
        <StatTile
          label="Awaiting first review"
          value={formatNumber(pendingCount)}
          hint={pendingCount === 0 ? "Queue is clear" : "No decision recorded yet"}
          trend="down-is-good"
          loading={pending.loading}
        />
        <StatTile
          label="Awaiting information"
          value={formatNumber(needsInfo.data?.total)}
          hint="Information requested from the trader"
          trend="down-is-good"
          loading={needsInfo.loading}
        />
        <StatTile
          label="Approved"
          value={formatNumber(approved.data?.total)}
          hint="Traders able to publish listings"
          loading={approved.loading}
        />
      </section>

      <DataTable<AdminTrader>
        columns={columns}
        rows={traders.data?.items}
        rowKey={(trader) => trader.id}
        loading={traders.loading}
        refreshing={traders.refreshing}
        error={traders.error}
        onRetry={traders.refetch}
        sort={sort}
        order={order}
        onSortChange={(key, nextOrder) => query.patch({ sort: key, order: nextOrder, page: null })}
        onRowClick={(trader) => router.push(`/admin/verification/${trader.id}`)}
        emptyTitle={activeFilterCount > 0 ? "No traders match these filters" : "No traders registered"}
        emptyDescription={
          activeFilterCount > 0
            ? "Try a different status, or clear the filters."
            : "Traders appear here when they register."
        }
        caption="Trader verification queue"
        toolbar={
          <FilterBar
            activeCount={activeFilterCount}
            onClear={() => query.clear(["search", "verification_status", "zone"])}
          >
            <SearchFilter
              value={search}
              onChange={(next) => query.patch({ search: next, page: null })}
              placeholder="Search store name or email…"
              className="w-full sm:w-72"
            />
            <SelectFilter
              label="Verification status"
              value={status}
              options={STATUS_OPTIONS}
              allLabel="Any status"
              onChange={(next) => query.patch({ verification_status: next, page: null })}
              className="w-full sm:w-52"
            />
            <SelectFilter
              label="Zone"
              value={zone}
              options={(zones.data?.zones ?? []).map((entry) => ({
                value: entry.zone,
                label: entry.zone,
                count: entry.count,
              }))}
              allLabel="All zones"
              onChange={(next) => query.patch({ zone: next, page: null })}
              className="w-full sm:w-48"
            />
          </FilterBar>
        }
        pagination={
          traders.data
            ? {
                page: traders.data.page,
                pageSize: traders.data.page_size,
                total: traders.data.total,
                totalPages: traders.data.total_pages,
                onPageChange: (next) => query.patch({ page: next }, { push: true }),
              }
            : undefined
        }
      />

      {pendingCount !== undefined && pendingCount > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[var(--turmeric)]/30 bg-[var(--turmeric)]/10 px-4 py-3 text-xs">
          <Clock className="h-4 w-4 text-[var(--turmeric)]" aria-hidden />
          <span>
            {pendingCount.toLocaleString()} trader{pendingCount === 1 ? "" : "s"} waiting on a first
            decision.
          </span>
          {status !== "pending" && (
            <button
              type="button"
              className="underline underline-offset-2"
              onClick={() => query.patch({ verification_status: "pending", page: null })}
            >
              Show only these
            </button>
          )}
        </div>
      )}

      {pendingCount === 0 && (approved.data?.total ?? 0) === 0 && !traders.loading && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <Store className="h-4 w-4" aria-hidden />
          No trader accounts exist yet.
        </div>
      )}

      {(approved.data?.total ?? 0) > 0 && status !== "approved" && (
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4 text-[var(--cardamom)]" aria-hidden />
          {(approved.data?.total ?? 0).toLocaleString()} traders are approved and can publish
          listings.
        </div>
      )}
    </>
  );
}
