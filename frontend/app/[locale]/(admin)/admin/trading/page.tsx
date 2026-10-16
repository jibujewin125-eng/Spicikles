"use client";

/**
 * Trading activity.
 *
 * An expression of interest is a farmer telling a trader they want to sell. The
 * status is a real column on the record and only the platform sets it — the
 * farmer and trader move it by contacting each other, and a completed trade is
 * recorded by the platform when both sides act.
 *
 * The console can decline an expression, which is the one moderation action here
 * that has an effect on both parties, so it requires a reason.
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftRight, Info } from "lucide-react";

import { adminApi, type AdminExpression } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import { useQueryState } from "@/components/admin/useQueryState";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { FilterBar, SelectFilter } from "@/components/admin/filters";
import {
  AdminPageHeader,
  StatTile,
  StatusPill,
  formatCurrency,
  formatNumber,
  formatRelative,
} from "@/components/admin/primitives";

const STATUS_OPTIONS = [
  { value: "pending", label: "Pending" },
  { value: "contacted", label: "Contacted" },
  { value: "transacted", label: "Transacted" },
  { value: "declined", label: "Declined" },
];

const PAGE_SIZE = 25;

export default function AdminTradingPage() {
  const router = useRouter();
  const query = useQueryState();
  const canManage = useHasPermission("trading.manage");

  const status = query.get("status") as AdminExpression["status"] | "";
  const commodity = query.get("commodity");
  const sort = query.get("sort", "created_at");
  const order = query.get("order", "desc") as "asc" | "desc";
  const page = query.getNumber("page", 1);

  const expressions = useAdminResource(
    (signal) =>
      adminApi.listTrading({
        status: status || undefined,
        commodity: commodity || undefined,
        sort: sort as "created_at" | "yield_qty_kg",
        order,
        page,
        page_size: PAGE_SIZE,
      }),
    [status, commodity, sort, order, page],
  );

  const stats = useAdminResource((signal) => adminApi.getStats(), []);
  const categories = useAdminResource((signal) => adminApi.marketplaceCategories(), []);

  const columns: Column<AdminExpression>[] = [
    {
      key: "created_at",
      header: "Raised",
      sortable: true,
      render: (expression) => (
        <span className="text-xs text-muted-foreground">{formatRelative(expression.created_at)}</span>
      ),
    },
    {
      key: "farmer",
      header: "Farmer",
      render: (expression) => (
        <div className="min-w-0">
          <div className="truncate text-sm">
            {expression.farmer?.name || expression.farmer?.email || "—"}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {expression.farmer?.email ?? "account unavailable"}
          </div>
        </div>
      ),
    },
    {
      key: "bid",
      header: "Listing",
      render: (expression) =>
        expression.bid ? (
          <div className="min-w-0">
            <div className="text-sm capitalize">{expression.bid.commodity.replace(/_/g, " ")}</div>
            <div className="font-mono text-[11px] text-muted-foreground">{expression.bid.public_id}</div>
          </div>
        ) : (
          <span className="text-xs text-muted-foreground">listing removed</span>
        ),
    },
    {
      key: "yield_qty_kg",
      header: "Quantity",
      sortable: true,
      render: (expression) => (
        <span className="text-sm tabular-nums">
          {expression.yield_qty_kg.toLocaleString()} kg
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (expression) => (
        <div className="space-y-1">
          <StatusPill status={expression.status} />
          {expression.farmer?.suspended && <StatusPill status="suspended" label="Farmer suspended" />}
        </div>
      ),
    },
    {
      key: "message_count",
      header: "Messages",
      secondary: true,
      render: (expression) => (
        <span className="text-sm tabular-nums">{expression.message_count.toLocaleString()}</span>
      ),
    },
    {
      key: "value",
      header: "Indicative value",
      secondary: true,
      render: (expression) =>
        expression.bid ? (
          <span className="text-sm tabular-nums text-muted-foreground">
            {formatCurrency(expression.yield_qty_kg * expression.bid.bid_price_per_kg)}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        ),
    },
  ];

  const activeFilterCount = [status, commodity].filter(Boolean).length;

  return (
    <>
      <AdminPageHeader
        title="Trading activity"
        description="Farmer expressions of interest on trader listings."
        onRefresh={() => {
          expressions.refetch();
          stats.refetch();
        }}
        refreshing={expressions.refreshing}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          label="Open expressions"
          value={formatNumber(stats.data?.open_expressions)}
          hint="Not yet declined or transacted"
          loading={stats.loading}
        />
        <StatTile
          label="Listings they refer to"
          value={formatNumber(stats.data?.active_bids)}
          hint="Currently live on the marketplace"
          loading={stats.loading}
          href="/admin/marketplace?state=active"
        />
        <StatTile
          label="Farmers active"
          value={formatNumber(stats.data?.active_farmers)}
          hint="Accounts of type farmer"
          loading={stats.loading}
        />
        <StatTile
          label="Transactions logged"
          value={formatNumber(stats.data?.total_trades)}
          hint="Completion events recorded"
          loading={stats.loading}
        />
      </section>

      {canManage && (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>
            Declining an expression is available from the record itself and requires a reason. The
            statuses <em>contacted</em> and <em>transacted</em> are set by the platform when the two
            parties act; they are not editable from here.
          </span>
        </div>
      )}

      <DataTable<AdminExpression>
        columns={columns}
        rows={expressions.data?.items}
        rowKey={(expression) => expression.id}
        loading={expressions.loading}
        refreshing={expressions.refreshing}
        error={expressions.error}
        onRetry={expressions.refetch}
        sort={sort}
        order={order}
        onSortChange={(key, nextOrder) => query.patch({ sort: key, order: nextOrder, page: null })}
        onRowClick={(expression) => router.push(`/admin/trading/${expression.id}`)}
        emptyTitle={activeFilterCount > 0 ? "No expressions match these filters" : "No trading activity yet"}
        emptyDescription={
          activeFilterCount > 0
            ? "Try a different status or commodity."
            : "Expressions appear when farmers express interest in a listing."
        }
        caption="Farmer expressions of interest"
        toolbar={
          <FilterBar
            activeCount={activeFilterCount}
            onClear={() => query.clear(["status", "commodity"])}
          >
            <SelectFilter
              label="Status"
              value={status}
              options={STATUS_OPTIONS}
              allLabel="Any status"
              onChange={(next) => query.patch({ status: next, page: null })}
              className="w-full sm:w-44"
            />
            <SelectFilter
              label="Commodity"
              value={commodity}
              options={(categories.data?.categories ?? []).map((entry) => ({
                value: entry.commodity,
                label: entry.commodity.replace(/_/g, " "),
              }))}
              allLabel="All commodities"
              onChange={(next) => query.patch({ commodity: next, page: null })}
              className="w-full sm:w-48"
            />
          </FilterBar>
        }
        pagination={
          expressions.data
            ? {
                page: expressions.data.page,
                pageSize: expressions.data.page_size,
                total: expressions.data.total,
                totalPages: expressions.data.total_pages,
                onPageChange: (next) => query.patch({ page: next }, { push: true }),
              }
            : undefined
        }
      />

      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden />
        Indicative value is quantity multiplied by the listing price. It is not a settled amount —
        the platform records no payment.
      </div>
    </>
  );
}
