"use client";

/**
 * Verification review for one trader.
 *
 * The decision is the point of this page, so the four outcomes are always
 * visible rather than hidden behind a menu, and the two that restrict a person's
 * ability to trade require a written reason. Approving does not: the reason for
 * granting access is self-evident, and demanding one would train reviewers to
 * type filler.
 *
 * What the decision actually governs is stated on the page. `verified` is the
 * single flag the bidding path and the row-level security policy consult, so an
 * approval is not cosmetic — the frontend says so rather than leaving the
 * operator to guess.
 */

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Info,
  MessageCircleQuestion,
  ShieldOff,
  Store,
} from "lucide-react";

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
  formatDate,
  formatDateTime,
  formatRelative,
  humanizeAction,
} from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

type Decision = "reject" | "request-info" | "unverify" | null;

export default function AdminTraderDetailPage() {
  const params = useParams<{ traderId: string }>();
  const router = useRouter();
  const traderId = params.traderId;

  const canVerify = useHasPermission("traders.verify");
  const canUpdate = useHasPermission("traders.update");

  const [decision, setDecision] = React.useState<Decision>(null);
  const [approveOpen, setApproveOpen] = React.useState(false);
  const [approveNote, setApproveNote] = React.useState("");
  const [approving, setApproving] = React.useState(false);

  const trader = useAdminResource(
    (signal) => adminApi.getTrader(traderId),
    [traderId],
    { enabled: Boolean(traderId) },
  );

  const record = trader.data;
  const isApproved = record?.verification_status === "approved";

  const handleApprove = React.useCallback(async () => {
    setApproving(true);
    try {
      await adminApi.verifyTrader(traderId, { note: approveNote.trim() || undefined });
      toast.success("Trader approved.", {
        description: "They can now publish listings on the marketplace.",
      });
      setApproveOpen(false);
      setApproveNote("");
      trader.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not approve this trader.");
    } finally {
      setApproving(false);
    }
  }, [traderId, approveNote, trader]);

  const handleReject = React.useCallback(
    async ({ reason }: { reason: string }) => {
      await adminApi.rejectTrader(traderId, { reason });
      toast.success("Verification rejected.", {
        description: "The trader cannot publish listings. They can be reconsidered later.",
      });
      trader.refetch();
    },
    [traderId, trader],
  );

  const handleRequestInfo = React.useCallback(
    async ({ reason }: { reason: string }) => {
      await adminApi.requestTraderInfo(traderId, { note: reason });
      toast.success("Information requested.");
      trader.refetch();
    },
    [traderId, trader],
  );

  const handleUnverify = React.useCallback(
    async ({ reason }: { reason: string }) => {
      await adminApi.unverifyTrader(traderId, { reason });
      toast.success("Verification withdrawn.", {
        description: "Their existing listings have also been ended.",
      });
      trader.refetch();
    },
    [traderId, trader],
  );

  if (trader.error) {
    return (
      <>
        <AdminPageHeader
          title="Trader"
          breadcrumbs={[{ label: "Verification", href: "/admin/verification" }, { label: "Detail" }]}
        />
        <Panel>
          <ErrorState error={trader.error} onRetry={trader.refetch} />
        </Panel>
      </>
    );
  }

  if (trader.loading || !record) {
    return (
      <>
        <AdminPageHeader
          title="Trader"
          breadcrumbs={[{ label: "Verification", href: "/admin/verification" }, { label: "Loading…" }]}
        />
        <Panel>
          <div className="space-y-3 p-4">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-4 w-32" />
          </div>
        </Panel>
      </>
    );
  }

  const title = record.store_name || "Unnamed store";

  return (
    <>
      <AdminPageHeader
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{record.account?.email ?? "account unavailable"}</span>
            <StatusPill status={record.verification_status} />
          </span>
        }
        breadcrumbs={[{ label: "Verification", href: "/admin/verification" }, { label: title }]}
        onRefresh={trader.refetch}
        refreshing={trader.refreshing}
        actions={
          canVerify ? (
            <div className="flex flex-wrap items-center gap-2">
              {!isApproved ? (
                <>
                  <Button size="sm" onClick={() => setApproveOpen(true)}>
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setDecision("request-info")}>
                    <MessageCircleQuestion className="mr-1.5 h-3.5 w-3.5" />
                    Request information
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => setDecision("reject")}>
                    Reject
                  </Button>
                </>
              ) : (
                <Button size="sm" variant="destructive" onClick={() => setDecision("unverify")}>
                  <ShieldOff className="mr-1.5 h-3.5 w-3.5" />
                  Withdraw verification
                </Button>
              )}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">
              Your role can view but not decide verifications.
            </span>
          )
        }
      />

      <div className="rounded-lg border border-border bg-card px-4 py-3">
        <div className="flex items-start gap-2 text-xs">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="space-y-1 text-muted-foreground">
            <p>
              Approval sets the flag that the listing endpoint and the marketplace row-level
              security policy both read. An approved trader can publish immediately; a withdrawn
              approval ends their active listings as well.
            </p>
            <p>
              No identity documents are collected by this platform, so this review is based on the
              profile details below. That is stated plainly here because a reviewer should not
              believe they have verified more than they have.
            </p>
          </div>
        </div>
      </div>

      {isApproved && (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--cardamom)]/30 bg-[var(--cardamom)]/10 px-4 py-2.5 text-xs">
          <CheckCircle2 className="h-4 w-4 text-[var(--cardamom)]" aria-hidden />
          Approved{record.verified_at ? ` on ${formatDate(record.verified_at)}` : ""}.
          {record.verification_note ? ` Note: ${record.verification_note}` : ""}
        </div>
      )}

      {record.verification_status === "rejected" && record.verification_note && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-xs">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden />
          <span>Rejected: {record.verification_note}</span>
        </div>
      )}

      {record.verification_status === "needs_info" && record.verification_note && (
        <div className="flex items-start gap-2 rounded-lg border border-[var(--turmeric)]/30 bg-[var(--turmeric)]/10 px-4 py-2.5 text-xs">
          <MessageCircleQuestion className="mt-0.5 h-4 w-4 shrink-0 text-[var(--turmeric)]" aria-hidden />
          <span>Information requested: {record.verification_note}</span>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Store profile" description="As supplied by the trader.">
          <dl className="grid grid-cols-2 gap-4 p-4">
            <KeyValue label="Store name">{record.store_name || "—"}</KeyValue>
            <KeyValue label="Zone">{record.zone || "—"}</KeyValue>
            <KeyValue label="Business type">
              <span className="capitalize">
                {record.business_type?.replace(/_/g, " ") || "—"}
              </span>
            </KeyValue>
            <KeyValue label="Listings created">{record.bid_count.toLocaleString()}</KeyValue>
            <KeyValue label="Registered">{formatDate(record.created_at)}</KeyValue>
            <KeyValue label="Verified">{record.verified ? "Yes" : "No"}</KeyValue>
            <div className="col-span-2">
              <dt className="text-xs font-medium text-muted-foreground">Address</dt>
              <dd className="mt-0.5 text-sm">{record.address || "—"}</dd>
            </div>
          </dl>
        </Panel>

        <Panel title="Account">
          <dl className="grid grid-cols-2 gap-4 p-4">
            <KeyValue label="Contact name">{record.account?.name || "—"}</KeyValue>
            <KeyValue label="Email">{record.account?.email ?? "—"}</KeyValue>
            <KeyValue label="Account status">
              {record.account?.suspended ? (
                <StatusPill status="suspended" />
              ) : record.account && !record.account.is_active ? (
                <StatusPill status="deactivated" />
              ) : (
                <StatusPill status="active" label="Active" />
              )}
            </KeyValue>
            <KeyValue label="Account created">
              {record.account ? formatDate(record.account.created_at) : "—"}
            </KeyValue>
            {record.user_id && (
              <div className="col-span-2">
                <Button variant="outline" size="sm" asChild>
                  <Link href={`/admin/users/${record.user_id}`}>Open the account record</Link>
                </Button>
              </div>
            )}
          </dl>
        </Panel>
      </div>

      <Panel title="Decision history" description="Every verification decision recorded for this trader.">
        {record.decisions.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            No decision has been recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {record.decisions.map((entry) => (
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
        <Button variant="ghost" size="sm" onClick={() => router.push("/admin/verification")}>
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          Verification queue
        </Button>
        <Separator className="flex-1" />
      </div>

      {/* Approval: a note is optional, so this is a plain dialog with a textarea
          rather than the reason-requiring one. */}
      {approveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Approve trader"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5">
            <h2 className="text-base font-semibold">Approve {title}?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              They will be able to publish listings immediately.
            </p>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="approve-note">
                Note<span className="ml-1 text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="approve-note"
                value={approveNote}
                onChange={(event) => setApproveNote(event.target.value)}
                rows={3}
                placeholder="Anything worth recording for the next reviewer."
                disabled={approving}
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setApproveOpen(false)}
                disabled={approving}
              >
                Cancel
              </Button>
              <Button size="sm" onClick={handleApprove} disabled={approving}>
                <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                {approving ? "Approving…" : "Approve trader"}
              </Button>
            </div>
          </div>
        </div>
      )}

      <ReasonDialog
        open={decision === "reject"}
        onOpenChange={(open) => setDecision(open ? "reject" : null)}
        title={`Reject ${title}?`}
        description="The trader will not be able to publish listings. This can be revisited later."
        consequence={
          <>
            They will be refused at <code className="text-[11px]">POST /traders/bids</code>. Nothing
            is deleted, and approval can be granted later.
          </>
        }
        reasonLabel="Reason for rejection"
        reasonPlaceholder="What was missing or unacceptable? The trader is shown this."
        confirmLabel="Reject verification"
        onConfirm={handleReject}
      />

      <ReasonDialog
        open={decision === "request-info"}
        onOpenChange={(open) => setDecision(open ? "request-info" : null)}
        title={`Request information from ${title}?`}
        description="Moves the trader to “awaiting information” until more details are supplied."
        reasonLabel="What do you need?"
        reasonPlaceholder="Be specific so the trader can respond in one turn."
        confirmLabel="Request information"
        destructive={false}
        onConfirm={handleRequestInfo}
      />

      <ReasonDialog
        open={decision === "unverify"}
        onOpenChange={(open) => setDecision(open ? "unverify" : null)}
        title={`Withdraw verification from ${title}?`}
        description="This takes effect immediately and affects their live listings."
        consequence={
          <>
            Their active listings are ended, and they can no longer publish. Any farmer currently
            looking at one of their listings will no longer see it.
          </>
        }
        reasonLabel="Reason for withdrawing verification"
        confirmLabel="Withdraw verification"
        onConfirm={handleUnverify}
      />
    </>
  );
}
