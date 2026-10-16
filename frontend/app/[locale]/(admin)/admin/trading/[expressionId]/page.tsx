"use client";

/**
 * One expression of interest.
 *
 * The farmer's identity is shown in full because an administrator investigating a
 * report genuinely needs it. What is never shown, here or anywhere in the console,
 * is a farmer's location — the platform does not store coordinates for farmers and
 * the audit redaction layer strips location keys on the way in, so there is no
 * value to display even if a template asked for one.
 */

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ArrowLeftRight, Ban, Info } from "lucide-react";

import { adminApi } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import { ReasonDialog } from "@/components/admin/dialogs";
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

export default function AdminExpressionDetailPage() {
  const params = useParams<{ expressionId: string }>();
  const router = useRouter();
  const expressionId = params.expressionId;

  const canManage = useHasPermission("trading.manage");
  const [declineOpen, setDeclineOpen] = React.useState(false);

  const expression = useAdminResource(
    (signal) => adminApi.getTradingRecord(expressionId),
    [expressionId],
    { enabled: Boolean(expressionId) },
  );

  const record = expression.data;
  const declined = record?.status === "declined";

  const handleDecline = React.useCallback(
    async ({ reason }: { reason: string }) => {
      await adminApi.declineExpression(expressionId, { reason });
      toast.success("Expression declined.", {
        description: "Both parties keep their records; the expression is marked declined.",
      });
      expression.refetch();
    },
    [expressionId, expression],
  );

  if (expression.error) {
    return (
      <>
        <AdminPageHeader
          title="Expression of interest"
          breadcrumbs={[{ label: "Trading", href: "/admin/trading" }, { label: "Detail" }]}
        />
        <Panel>
          <ErrorState error={expression.error} onRetry={expression.refetch} />
        </Panel>
      </>
    );
  }

  if (expression.loading || !record) {
    return (
      <>
        <AdminPageHeader
          title="Expression of interest"
          breadcrumbs={[{ label: "Trading", href: "/admin/trading" }, { label: "Loading…" }]}
        />
        <Panel>
          <div className="space-y-3 p-4">
            <Skeleton className="h-6 w-52" />
            <Skeleton className="h-4 w-72" />
          </div>
        </Panel>
      </>
    );
  }

  const indicative =
    record.bid ? record.yield_qty_kg * record.bid.bid_price_per_kg : null;

  return (
    <>
      <AdminPageHeader
        title="Expression of interest"
        description={<StatusPill status={record.status} />}
        breadcrumbs={[
          { label: "Trading", href: "/admin/trading" },
          { label: formatRelative(record.created_at) },
        ]}
        onRefresh={expression.refetch}
        refreshing={expression.refreshing}
        actions={
          canManage && !declined ? (
            <Button size="sm" variant="destructive" onClick={() => setDeclineOpen(true)}>
              <Ban className="mr-1.5 h-3.5 w-3.5" />
              Decline
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Farmer">
          {record.farmer ? (
            <dl className="grid grid-cols-2 gap-4 p-4">
              <KeyValue label="Name">{record.farmer.name || "—"}</KeyValue>
              <KeyValue label="Email">{record.farmer.email}</KeyValue>
              <KeyValue label="Account status">
                {record.farmer.suspended ? (
                  <StatusPill status="suspended" />
                ) : (
                  <StatusPill status="active" label="Active" />
                )}
              </KeyValue>
              <KeyValue label="Raised">{formatDateTime(record.created_at)}</KeyValue>
              <div className="col-span-2">
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/admin/users/${record.farmer.id}`}>Open the account record</Link>
                </Button>
              </div>
            </dl>
          ) : (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              The farmer account for this expression no longer exists.
            </p>
          )}
        </Panel>

        <Panel
          title="Listing"
          actions={
            record.bid ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/admin/marketplace/${record.bid.id}`}>Open listing</Link>
              </Button>
            ) : undefined
          }
        >
          {record.bid ? (
            <dl className="grid grid-cols-2 gap-4 p-4">
              <KeyValue label="Commodity">
                <span className="capitalize">{record.bid.commodity.replace(/_/g, " ")}</span>
              </KeyValue>
              <KeyValue label="Price per kg">{formatCurrency(record.bid.bid_price_per_kg)}</KeyValue>
              <KeyValue label="Quantity offered">
                {record.yield_qty_kg.toLocaleString()} kg
              </KeyValue>
              <KeyValue label="Indicative value">
                {indicative !== null ? formatCurrency(indicative) : "—"}
              </KeyValue>
              <KeyValue label="Reference">
                <span className="font-mono text-xs">{record.bid.public_id}</span>
              </KeyValue>
              <KeyValue label="Messages exchanged">
                {record.message_count.toLocaleString()}
              </KeyValue>
            </dl>
          ) : (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              The listing this expression referred to no longer exists.
            </p>
          )}
        </Panel>
      </div>

      {record.message_count_note && (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span>{record.message_count_note}</span>
        </div>
      )}

      <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
        <ArrowLeftRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <span>
          Indicative value is quantity multiplied by the asking price at the time of this view. It is
          not a settled amount: this platform records no payment, so no completed value exists to
          report.
        </span>
      </div>

      <Panel title="Moderation history" description="Actions recorded against this expression.">
        {record.moderation_history.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No moderation action has been taken.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {record.moderation_history.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 px-4 py-2.5">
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
        <Button variant="ghost" size="sm" onClick={() => router.push("/admin/trading")}>
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          All trading activity
        </Button>
        <Separator className="flex-1" />
      </div>

      <ReasonDialog
        open={declineOpen}
        onOpenChange={setDeclineOpen}
        title="Decline this expression of interest?"
        description="Both parties keep their records; the expression is marked declined and can be reopened by the platform."
        consequence={
          <>
            {record.farmer?.email ?? "The farmer"} and the trader will both see this expression as
            declined.
          </>
        }
        reasonLabel="Reason for declining"
        confirmLabel="Decline expression"
        onConfirm={handleDecline}
      />
    </>
  );
}
