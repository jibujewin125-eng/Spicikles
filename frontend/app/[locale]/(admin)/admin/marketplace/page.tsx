"use client";

/**
 * Listing moderation.
 *
 * A listing is a trader's bid. Ending one is genuinely visible to farmers, so it
 * requires a reason and is reversible — restoring adds a fresh window counted from
 * now, because reviving a listing with an expiry in the past would be a control
 * that appears to do nothing.
 */

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Store } from "lucide-react";

import { adminApi, type AdminListing } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import { useQueryState } from "@/components/admin/useQueryState";
import { DataTable, type Column } from "@/components/admin/DataTable";
import { ConfirmDialog, ReasonDialog } from "@/components/admin/dialogs";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/admin/filters";
import {
  AdminPageHeader,
  StatusPill,
  formatCurrency,
  formatDate,
  formatRelative,
} from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";

const STATE_OPTIONS = [
  { value: "active", label: "Live" },
  { value: "expired", label: "Ended" },
  { value: "all", label: "All" },
];

const PAGE_SIZE = 25;

export default function AdminMarketplacePage() {
  const router = useRouter();
  const query = useQueryState();
  const canModerate = useHasPermission("listings.moderate");

  const search = query.get("search");
  const commodity = query.get("commodity");
  const state = (query.get("state", "all") as "active" | "expired" | "all") || "all";
  const verifiedOnly = query.getBool("verified_only");
  const sort = query.get("sort", "created_at");
  const order = query.get("order", "desc") as "asc" | "desc";
  const page = query.getNumber("page", 1);

  const [endTarget, setEndTarget] = React.useState<AdminListing | null>(null);
  const [restoreTarget, setRestoreTarget] = React.useState<AdminListing | null>(null);

  const listings = useAdminResource(
    (signal) =>
      adminApi.listListings({
        search: search || undefined,
        commodity: commodity || undefined,
        state,
        verified_only: verifiedOnly || undefined,
        sort: sort as "created_at" | "bid_price_per_kg" | "active_until",
        order,
        page,
        page_size: PAGE_SIZE,
      }),
    [search, commodity, state, verifiedOnly, sort, order, page],
  );

  const categories = useAdminResource((signal) => adminApi.marketplaceCategories(), []);

  const handleEnd = React.useCallback(
    async ({ reason }: { reason: string }) => {
      if (!endTarget) return;
      await adminApi.deactivateListing(endTarget.id, { reason });
      toast.success("Listing ended.", {
        description: "Farmers will no longer see it on the marketplace.",
      });
      listings.refetch();
    },
    [endTarget, listings],
  );

  const handleRestore = React.useCallback(async () => {
    if (!restoreTarget) return;
    await adminApi.restoreListing(restoreTarget.id, { days: 7, reason: "Listing restored by admin" });
    toast.success("Listing restored for 7 days.");
    listings.refetch();
  }, [restoreTarget, listings]);

  const columns: Column<AdminListing>[] = [
    {
      key: "commodity",
      header: "Listing",
      render: (listing) => (
        <div className="min-w-0">
          <div className="text-sm font-medium capitalize">{listing.commodity.replace(/_/g, " ")}</div>
          <div className="truncate font-mono text-[11px] text-muted-foreground">
            {listing.public_id}
          </div>
        </div>
      ),
    },
    {
      key: "trader",
      header: "Trader",
      render: (listing) => (
        <div className="min-w-0">
          <div className="truncate text-sm">{listing.trader?.store_name ?? "—"}</div>
          <div className="truncate text-xs text-muted-foreground">
            {listing.trader?.zone ?? listing.trader?.email ?? "—"}
          </div>
        </div>
      ),
    },
    {
      key: "bid_price_per_kg",
      header: "Price / kg",
      sortable: true,
      render: (listing) => (
        <span className="text-sm tabular-nums">{formatCurrency(listing.bid_price_per_kg)}</span>
      ),
    },
    {
      key: "state",
      header: "State",
      render: (listing) => (
        <div className="space-y-1">
          <StatusPill status={listing.is_active ? "active" : "expired"} label={listing.is_active ? "Live" : "Ended"} />
          {listing.trader && !listing.trader.verified && (
            <StatusPill status="pending" label="Trader unverified" />
          )}
        </div>
      ),
    },
    {
      key: "expression_count",
      header: "Interest",
      secondary: true,
      render: (listing) => (
        <span className="text-sm tabular-nums">{listing.expression_count.toLocaleString()}</span>
      ),
    },
    {
      key: "active_until",
      header: "Ends",
      sortable: true,
      secondary: true,
      render: (listing) => (
        <span className="text-xs text-muted-foreground">
          {listing.active_until ? formatDate(listing.active_until) : "—"}
        </span>
      ),
    },
    {
      key: "created_at",
      header: "Published",
      sortable: true,
      secondary: true,
      render: (listing) => (
        <span className="text-xs text-muted-foreground">{formatRelative(listing.created_at)}</span>
      ),
    },
    {
      key: "actions",
      header: "",
      headerClassName: "text-right",
      className: "text-right",
      render: (listing) =>
        canModerate ? (
          listing.is_active ? (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs text-destructive hover:text-destructive"
              onClick={(event) => {
                event.stopPropagation();
                setEndTarget(listing);
              }}
            >
              End listing
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={(event) => {
                event.stopPropagation();
                setRestoreTarget(listing);
              }}
            >
              Restore
            </Button>
          )
        ) : null,
    },
  ];

  const activeFilterCount = [
    search,
    commodity,
    state !== "all" ? state : "",
    verifiedOnly ? "1" : "",
  ].filter(Boolean).length;

  return (
    <>
      <AdminPageHeader
        title="Listings"
        description="Every trader bid. Ending one removes it from the farmer-facing marketplace immediately."
        onRefresh={listings.refetch}
        refreshing={listings.refreshing}
      />

      <DataTable<AdminListing>
        columns={columns}
        rows={listings.data?.items}
        rowKey={(listing) => listing.id}
        loading={listings.loading}
        refreshing={listings.refreshing}
        error={listings.error}
        onRetry={listings.refetch}
        sort={sort}
        order={order}
        onSortChange={(key, nextOrder) => query.patch({ sort: key, order: nextOrder, page: null })}
        onRowClick={(listing) => router.push(`/admin/marketplace/${listing.id}`)}
        emptyTitle={activeFilterCount > 0 ? "No listings match these filters" : "No listings yet"}
        emptyDescription={
          activeFilterCount > 0
            ? "Try a wider state or clear the filters."
            : "Traders publish listings from their portal."
        }
        caption="Marketplace listings"
        toolbar={
          <FilterBar
            activeCount={activeFilterCount}
            onClear={() => query.clear(["search", "commodity", "state", "verified_only"])}
          >
            <SearchFilter
              value={search}
              onChange={(next) => query.patch({ search: next, page: null })}
              placeholder="Search reference, store or price…"
              className="w-full sm:w-72"
            />
            <SelectFilter
              label="Commodity"
              value={commodity}
              options={(categories.data?.categories ?? []).map((entry) => ({
                value: entry.commodity,
                label: entry.commodity.replace(/_/g, " "),
                count: entry.bid_count,
              }))}
              allLabel="All commodities"
              onChange={(next) => query.patch({ commodity: next, page: null })}
              className="w-full sm:w-48"
            />
            <SelectFilter
              label="State"
              value={state === "all" ? "" : state}
              options={STATE_OPTIONS}
              allLabel="Any state"
              onChange={(next) => query.patch({ state: next || null, page: null })}
              className="w-full sm:w-36"
            />
          </FilterBar>
        }
        pagination={
          listings.data
            ? {
                page: listings.data.page,
                pageSize: listings.data.page_size,
                total: listings.data.total,
                totalPages: listings.data.total_pages,
                onPageChange: (next) => query.patch({ page: next }, { push: true }),
              }
            : undefined
        }
      />

      {categories.data?.note && (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <Store className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{categories.data.note}</span>
        </div>
      )}

      <ReasonDialog
        open={endTarget !== null}
        onOpenChange={(open) => !open && setEndTarget(null)}
        title={`End this ${endTarget?.commodity.replace(/_/g, " ") ?? ""} listing?`}
        description="The listing stops being visible to farmers straight away."
        consequence={
          <>
            <strong>{endTarget?.trader?.store_name ?? "The trader"}</strong> loses{" "}
            {endTarget?.expression_count ?? 0} expression
            {(endTarget?.expression_count ?? 0) === 1 ? "" : "s"} of interest from the marketplace.
            The trader is not notified automatically. This can be reversed.
          </>
        }
        reasonLabel="Reason for ending the listing"
        confirmLabel="End listing"
        onConfirm={handleEnd}
      />

      <ConfirmDialog
        open={restoreTarget !== null}
        onOpenChange={(open) => !open && setRestoreTarget(null)}
        title="Restore this listing?"
        description="It becomes visible again for 7 days from now. It cannot be restored with its original expiry, because that date may already have passed."
        confirmLabel="Restore for 7 days"
        destructive={false}
        onConfirm={handleRestore}
      />
    </>
  );
}
