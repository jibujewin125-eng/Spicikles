"use client";

/**
 * A single account, and the actions available on it.
 *
 * Every action here is consequential and reversible, so each one asks for a
 * written reason before it is sent; the backend enforces the same minimum, which
 * means an entry in the audit trail always explains itself. Restoration is
 * offered as the inverse of whichever restriction is in force, and a reversibly
 * applied change is confirmed with a toast rather than a silent state flip.
 */

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  Ban,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";

import { adminApi } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import { ConfirmDialog, ReasonDialog } from "@/components/admin/dialogs";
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
import { DownloadButton } from "@/components/ui/DownloadButton";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";

type DialogKind = "suspend" | "deactivate" | null;

export default function AdminUserDetailPage() {
  const params = useParams<{ userId: string }>();
  const router = useRouter();
  const userId = params.userId;

  const canSuspend = useHasPermission("users.suspend");
  const canRestore = useHasPermission("users.restore");
  const canUpdate = useHasPermission("users.update");
  const canExport = useHasPermission("users.export");
  const canReadAudit = useHasPermission("audit.read");

  const [dialog, setDialog] = React.useState<DialogKind>(null);
  const [recoveryOpen, setRecoveryOpen] = React.useState(false);

  const user = useAdminResource(
    (signal) => adminApi.getUser(userId),
    [userId],
    { enabled: Boolean(userId) },
  );

  const record = user.data;

  const handleSuspend = React.useCallback(
    async ({ reason, durationDays }: { reason: string; durationDays?: number }) => {
      await adminApi.suspendUser(userId, {
        reason,
        duration_days: durationDays ?? null,
      });
      toast.success(
        durationDays
          ? `Suspended for ${durationDays} day${durationDays === 1 ? "" : "s"}.`
          : "Account suspended indefinitely.",
      );
      user.refetch();
    },
    [userId, user],
  );

  const handleDeactivate = React.useCallback(
    async ({ reason }: { reason: string }) => {
      await adminApi.deactivateUser(userId, { reason });
      toast.success("Account deactivated.");
      user.refetch();
    },
    [userId, user],
  );

  const handleRestore = React.useCallback(async () => {
    await adminApi.restoreUser(userId, {
      reason: record?.suspended ? "Suspension lifted" : "Account reactivated",
    });
    toast.success("Access restored.");
    user.refetch();
  }, [userId, record?.suspended, user]);

  const handleRecoveryCode = React.useCallback(async () => {
    const result = await adminApi.sendRecoveryCode(userId);
    toast.success(result.message || "Recovery code issued.", {
      description: `Valid until ${formatDateTime(result.expires_at)}.`,
    });
    user.refetch();
  }, [userId, user]);

  if (user.error) {
    return (
      <>
        <AdminPageHeader
          title="Account"
          breadcrumbs={[{ label: "Accounts", href: "/admin/users" }, { label: "Detail" }]}
        />
        <Panel>
          <ErrorState error={user.error} onRetry={user.refetch} />
        </Panel>
      </>
    );
  }

  if (user.loading || !record) {
    return (
      <>
        <AdminPageHeader
          title="Account"
          breadcrumbs={[{ label: "Accounts", href: "/admin/users" }, { label: "Loading…" }]}
        />
        <Panel>
          <div className="space-y-3 p-4">
            <Skeleton className="h-6 w-56 max-w-full" />
            <Skeleton className="h-4 w-72 max-w-full" />
            <Skeleton className="h-4 w-40 max-w-full" />
          </div>
        </Panel>
      </>
    );
  }

  const restricted = record.suspended || !record.is_active;
  const title = record.name || record.email.split("@")[0];

  return (
    <>
      <AdminPageHeader
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span>{record.email}</span>
            {record.admin_role_label && <StatusPill status="info" label={record.admin_role_label} />}
          </span>
        }
        breadcrumbs={[{ label: "Accounts", href: "/admin/users" }, { label: title }]}
        onRefresh={user.refetch}
        refreshing={user.refreshing}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!restricted && canSuspend && (
              <Button size="sm" variant="outline" onClick={() => setDialog("suspend")}>
                <Ban className="mr-1.5 h-3.5 w-3.5" />
                Suspend
              </Button>
            )}
            {!restricted && canUpdate && (
              <Button size="sm" variant="destructive" onClick={() => setDialog("deactivate")}>
                Deactivate
              </Button>
            )}
            {restricted && canRestore && (
              <Button size="sm" onClick={() => setRecoveryOpen(true)}>
                <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                Restore access
              </Button>
            )}
            {canUpdate && (
              <Button size="sm" variant="outline" onClick={handleRecoveryCode}>
                <KeyRound className="mr-1.5 h-3.5 w-3.5" />
                Issue recovery code
              </Button>
            )}
            {canExport && (
              <DownloadButton
                url={adminApi.userExportUrl(userId)}
                fileName={`account-${userId}.json`}
                label="Export record"
                size="sm"
                variant="outline"
              />
            )}
          </div>
        }
      />

      {restricted && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-medium">
            <ShieldAlert className="h-4 w-4 text-destructive" aria-hidden />
            {record.suspended ? "Suspended" : "Deactivated"}
          </div>
          <div className="mt-1 space-y-0.5 text-xs text-muted-foreground">
            {record.suspended && record.suspension_reason && (
              <p>Reason: {record.suspension_reason}</p>
            )}
            {record.suspended && (
              <p>
                {record.suspension_expires_at
                  ? `Lifts automatically on ${formatDateTime(record.suspension_expires_at)}.`
                  : "Indefinite — no automatic expiry."}
              </p>
            )}
            {!record.is_active && !record.suspended && (
              <p>This account has been switched off and cannot sign in.</p>
            )}
            <p>Enforced on the next request, not at token expiry.</p>
          </div>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Account">
          <dl className="grid grid-cols-2 gap-4 p-4">
            <KeyValue label="Account type">
              <span className="capitalize">{record.role}</span>
            </KeyValue>
            <KeyValue label="Administrative role">
              {record.admin_role_label ?? "—"}
            </KeyValue>
            <KeyValue label="Status">
              <StatusPill
                status={record.suspended ? "suspended" : record.is_active ? "active" : "deactivated"}
                label={record.suspended ? "Suspended" : record.is_active ? "Active" : "Deactivated"}
              />
            </KeyValue>
            <KeyValue label="Two-factor">
              {record.two_factor_enabled ? "Enabled" : "Not enabled"}
            </KeyValue>
            <KeyValue label="Registered">
              <span title={formatDateTime(record.created_at)}>{formatDate(record.created_at)}</span>
            </KeyValue>
            <KeyValue label="Expressions of interest">
              {record.expression_count.toLocaleString()}
            </KeyValue>
          </dl>
        </Panel>

        <Panel
          title="Trader profile"
          description="Present only for accounts registered as traders."
          actions={
            record.trader ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href={`/admin/verification/${record.trader.id}`}>Open verification</Link>
              </Button>
            ) : undefined
          }
        >
          {record.trader ? (
            <dl className="grid grid-cols-2 gap-4 p-4">
              <KeyValue label="Store name">{record.trader.store_name || "—"}</KeyValue>
              <KeyValue label="Zone">{record.trader.zone || "—"}</KeyValue>
              <KeyValue label="Verification">
                <StatusPill
                  status={record.trader.verified ? "verified" : record.trader.verification_status}
                  label={
                    record.trader.verified
                      ? "Verified"
                      : record.trader.verification_status.replace(/_/g, " ")
                  }
                />
              </KeyValue>
              <KeyValue label="Listings created">
                {(record.trader.bid_count ?? 0).toLocaleString()}
              </KeyValue>
            </dl>
          ) : (
            <p className="px-4 py-6 text-sm text-muted-foreground">
              This account has no trader profile.
            </p>
          )}
        </Panel>
      </div>

      <Panel
        title="History"
        description={
          canReadAudit
            ? "Actions taken on this account, and actions this account took as an administrator."
            : "Your role can view the account but not its audit history."
        }
      >
        {!canReadAudit ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            Reading audit history requires the audit permission.
          </p>
        ) : record.history.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted-foreground">
            Nothing recorded against this account yet.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {record.history.map((entry) => (
              <li key={entry.id} className="flex items-start gap-3 px-4 py-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2">
                    <span className="text-sm">{humanizeAction(entry.action)}</span>
                    <StatusPill status={entry.outcome} />
                  </div>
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
        <Button variant="ghost" size="sm" onClick={() => router.push("/admin/users")}>
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          All accounts
        </Button>
        <Separator className="flex-1" />
      </div>

      <ReasonDialog
        open={dialog === "suspend"}
        onOpenChange={(open) => setDialog(open ? "suspend" : null)}
        title={`Suspend ${title}?`}
        description="The account loses access on its next request. Nothing is deleted, and all history is preserved."
        consequence={
          <>
            <strong>{record.email}</strong> will be refused at sign-in and on every request until the
            suspension is lifted.
          </>
        }
        reasonLabel="Reason for suspension"
        confirmLabel="Suspend account"
        withDuration
        onConfirm={handleSuspend}
      />

      <ReasonDialog
        open={dialog === "deactivate"}
        onOpenChange={(open) => setDialog(open ? "deactivate" : null)}
        title={`Deactivate ${title}?`}
        description="Deactivation closes the account rather than restricting it for a period."
        consequence={
          <>
            <strong>{record.email}</strong> will be unable to sign in. You can reactivate the account
            later; its data is kept.
          </>
        }
        reasonLabel="Reason for deactivation"
        confirmLabel="Deactivate account"
        onConfirm={handleDeactivate}
      />

      <ConfirmDialog
        open={recoveryOpen}
        onOpenChange={setRecoveryOpen}
        title="Restore access?"
        description="Lifts any suspension and reactivates the account. The reason is recorded in the audit trail."
        confirmLabel="Restore access"
        destructive={false}
        onConfirm={handleRestore}
      />
    </>
  );
}
