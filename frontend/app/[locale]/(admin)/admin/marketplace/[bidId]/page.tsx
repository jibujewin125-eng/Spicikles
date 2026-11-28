"use client";

/**
 * One listing, with its moderation history.
 *
 * The page states which trader published it and whether that trader is verified,
 * because an unverified trader's listing should not exist — the bidding endpoint
 * refuses to create one — so seeing one here is itself a signal worth surfacing.
 */

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ImageOff, ShieldAlert, Store } from "lucide-react";

import { adminApi } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { resolveUploadUrl } from "@/lib/backend-origin";
import { useHasPermission } from "@/components/admin/AdminGuard";
import { ConfirmDialog, ReasonDialog } from "@/components/admin/dialogs";
import {
  AdminPageHeader,
  ErrorState,
  KeyValue,
  Panel,
  StatusPill,
  formatCurrency,
  formatDateTime,
  formatRelative,
  humanizeAction,
} from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";

export default function AdminListingDetailPage() {
  const params = useParams<{ bidId: string }>();
  const router = useRouter();
  const bidId = params.bidId;

  const canModerate = useHasPermission("listings.moderate");
  const [endOpen, setEndOpen] = React.useState(false);
  const [restoreOpen, setRestoreOpen] = React.useState(false);

  const listing = useAdminResource((signal) => adminApi.getListing(bidId), [bidId], {
    enabled: Boolean(bidId),
  });

  const record = listing.data;

  const handleEnd = React.useCallback(
    async ({ reason }: { reason: string }) => {
      await adminApi.deactivateListing(bidId, { reason });
      toast.success("Listing ended.");
      listing.refetch();
    },
    [bidId, listing],
  );

  const handleRestore = React.useCallback(async () => {
    await adminApi.restoreListing(bidId, { days: 7, reason: "Listing restored by admin" });
    toast.success("Listing restored for 7 days.");
    listing.refetch();
  }, [bidId, listing]);

  if (listing.error) {
    return (
      <>
        <AdminPageHeader
          title="Listing"
          breadcrumbs={[{ label: "Listings", href: "/admin/marketplace" }, { label: "Detail" }]}
        />
        <Panel>
          <ErrorState error={listing.error} onRetry={listing.refetch} />
        </Panel>
      </>
    );
  }

  if (listing.loading || !record) {
    return (
      <>
        <AdminPageHeader
          title="Listing"
          breadcrumbs={[{ label: "Listings", href: "/admin/marketplace" }, { label: "Loading…" }]}
        />
        <Panel>
          <div className="space-y-3 p-4">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
          </div>
        </Panel>
      </>
    );
  }

  const title = `${record.commodity.replace(/_/g, " ")} listing`;

  return (
    <>
      <AdminPageHeader
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-xs">{record.public_id}</span>
            <StatusPill status={record.is_active ? "active" : "expired"} label={record.is_active ? "Live" : "Ended"} />
          </span>
        }
        breadcrumbs={[{ label: "Listings", href: "/admin/marketplace" }, { label: record.public_id }]}
        onRefresh={listing.refetch}
        refreshing={listing.refreshing}
        actions={
          canModerate ? (
            record.is_active ? (
              <Button size="sm" variant="destructive" onClick={() => setEndOpen(true)}>
                End listing
              </Button>
            ) : (
              <Button size="sm" onClick={() => setRestoreOpen(true)}>
                Restore for 7 days
              </Button>
            )
          ) : undefined
        }
      />

      {record.trader && !record.trader.verified && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <span>
            This listing belongs to a trader who is not currently verified. New listings cannot be
            published by unverified traders, so this one predates the withdrawal of their
            verification.
          </span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Listing">
          <dl className="grid grid-cols-2 gap-4 p-4">
            <KeyValue label="Commodity">
              <span className="capitalize">{record.commodity.replace(/_/g, " ")}</span>
            </KeyValue>
            <KeyValue label="Price per kg">{formatCurrency(record.bid_price_per_kg)}</KeyValue>
            <KeyValue label="Published">{formatDateTime(record.created_at)}</KeyValue>
            <KeyValue label="Ends">{formatDateTime(record.active_until)}</KeyValue>
            <KeyValue label="Expressions of interest">
              {record.expression_count.toLocaleString()}
            </KeyValue>
            <KeyValue label="State">
              <StatusPill status={record.is_active ? "active" : "expired"} label={record.is_active ? "Live" : "Ended"} />
            </KeyValue>
          </dl>

          {record.image_url && (
            <div className="border-t border-border p-4">
              <div className="relative h-40 w-full overflow-hidden rounded-lg border border-border">
                <Image
                  src={resolveUploadUrl(record.image_url)}
                  alt={`${record.commodity} listing image`}
                  fill
                  className="object-cover"
                  sizes="(max-width: 768px) 100vw, 400px"
                />
              </div>
            </div>
          )}
        </Panel>

        <Panel
          title="Trader"
          actions={
            record.trader ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/admin/verification/${record.trader.id}`}>Verification record</Link>
              </Button>
            ) : undefined
          }
        >
          {record.trader ? (
            <dl className="grid grid-cols-2 gap-4 p-4">
              <KeyValue label="Store name">{record.trader.store_name || "—"}</KeyValue>
              <KeyValue label="Zone">{record.trader.zone || "—"}</KeyValue>
              <KeyValue label="Verified">
                <StatusPill status={record.trader.verified ? "verified" : "pending"} />
              </KeyValue>
              <KeyValue label="Contact">{record.trader.email ?? "—"}</KeyValue>
              {record.trader.user_id && (
                <div className="col-span-2">
                  <Link
                    href={`/admin/users/${record.trader.user_id}`}
                    className="text-xs underline underline-offset-2"
                  >
                    Open the account record
                  </Link>
                </div>
              )}
            </dl>
          ) : (
            <p className="flex items-center gap-2 px-4 py-6 text-sm text-muted-foreground">
              <ImageOff className="h-4 w-4" aria-hidden />
              The trader profile for this listing no longer exists.
            </p>
          )}
        </Panel>
      </div>

      <Panel title="Moderation history" description="Actions taken on this listing.">
        {record.moderation_history.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No moderation action has been taken on this listing.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {record.moderation_history.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 px-4 py-2.5">
                <Store className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <span className="text-sm">{humanizeAction(entry.action)}</span>
                  {entry.reason && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{entry.reason}</p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <div className="text-xs text-muted-foreground">{formatRelative(entry.created_at)}</div>
                  {entry.actor_email && (
                    <div className="text-[11px] text-muted-foreground/70">{entry.actor_email}</div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <div className="flex items-center gap-2 pt-1">
        <Separator className="flex-1" />
        <Button variant="ghost" size="sm" onClick={() => router.push("/admin/marketplace")}>
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          All listings
        </Button>
        <Separator className="flex-1" />
      </div>

      <ReasonDialog
        open={endOpen}
        onOpenChange={setEndOpen}
        title={`End this ${record.commodity.replace(/_/g, " ")} listing?`}
        description="It stops being visible to farmers immediately."
        consequence={
          <>
            {record.expression_count} expression
            {record.expression_count === 1 ? "" : "s"} of interest will no longer have a live
            listing behind them. Reversible.
          </>
        }
        reasonLabel="Reason for ending the listing"
        confirmLabel="End listing"
        onConfirm={handleEnd}
      />

      <ConfirmDialog
        open={restoreOpen}
        onOpenChange={setRestoreOpen}
        title="Restore this listing?"
        description="It becomes visible again for 7 days from now."
        confirmLabel="Restore for 7 days"
        destructive={false}
        onConfirm={handleRestore}
      />
    </>
  );
}
