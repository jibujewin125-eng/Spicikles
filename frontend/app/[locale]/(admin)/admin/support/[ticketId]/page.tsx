"use client";

/**
 * One support ticket, and the workflow for answering it.
 *
 * Two things matter here that the reports console does not have to think
 * about. First, the sender is often anonymous — the contact address is the
 * primary identity, and a linked account is a bonus, never a proof. Second, a
 * reply has two destinations: the console (always) and the contact address by
 * email (only when delivery is configured). The composer says which happened,
 * because "answered" must never mean "an email went out somewhere".
 */

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, ExternalLink, Mail, Send } from "lucide-react";

import { adminApi, SUPPORT_TOPIC_LABELS, type SupportStatus } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import {
  AdminPageHeader,
  ErrorState,
  KeyValue,
  Panel,
  StatusPill,
  formatDateTime,
  formatRelative,
} from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";

const STATUS_LABEL: Record<SupportStatus, string> = {
  open: "Open",
  answered: "Answered",
  closed: "Closed",
};

export default function AdminSupportTicketDetailPage() {
  const params = useParams<{ ticketId: string }>();
  const router = useRouter();
  const ticketId = params.ticketId;

  const canManage = useHasPermission("support.manage");

  const ticket = useAdminResource((signal) => adminApi.getSupportTicket(ticketId), [ticketId], {
    enabled: Boolean(ticketId),
  });

  const [reply, setReply] = React.useState("");
  const [emailCopy, setEmailCopy] = React.useState(true);
  const [pendingReply, setPendingReply] = React.useState(false);

  const [nextStatus, setNextStatus] = React.useState<SupportStatus | "">("");
  const [reason, setReason] = React.useState("");
  const [pendingStatus, setPendingStatus] = React.useState(false);

  const record = ticket.data;

  // Default the transition picker to the first transition the backend offers.
  // Render-time adjustment (not an effect) — the picker keeps whatever the
  // operator chose, and resets only while it is empty.
  if (record && nextStatus === "") {
    const first = record.allowed_status_transitions[0];
    if (first) setNextStatus(first);
  }

  const sendReply = React.useCallback(async () => {
    if (reply.trim().length < 2) {
      toast.error("A reply needs at least 2 characters.");
      return;
    }
    setPendingReply(true);
    try {
      const result = await adminApi.replySupportTicket(ticketId, {
        body: reply.trim(),
        email_copy: emailCopy,
      });
      if (result.email_sent) {
        toast.success("Reply stored and queued for delivery to the contact address.");
      } else if (emailCopy) {
        toast.info("Reply stored. Email delivery is not configured, so it is only readable in the widget.");
      } else {
        toast.success("Reply stored. The sender can read it in the widget after a 2FA proof.");
      }
      setReply("");
      ticket.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not send the reply.");
    } finally {
      setPendingReply(false);
    }
  }, [ticketId, reply, emailCopy, ticket]);

  const applyStatus = React.useCallback(async () => {
    if (!nextStatus) return;
    if (reason.trim().length < 3) {
      toast.error("A short reason is required for every status change.");
      return;
    }
    setPendingStatus(true);
    try {
      await adminApi.setSupportTicketStatus(ticketId, { status: nextStatus, reason: reason.trim() });
      toast.success(`Ticket marked ${STATUS_LABEL[nextStatus].toLowerCase()}.`);
      setNextStatus("");
      setReason("");
      ticket.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the status.");
    } finally {
      setPendingStatus(false);
    }
  }, [ticketId, nextStatus, reason, ticket]);

  if (ticket.error) {
    return (
      <>
        <AdminPageHeader
          title="Support ticket"
          breadcrumbs={[{ label: "Support", href: "/admin/support" }, { label: "Detail" }]}
        />
        <Panel>
          <ErrorState error={ticket.error} onRetry={ticket.refetch} />
        </Panel>
      </>
    );
  }

  if (ticket.loading || !record) {
    return (
      <>
        <AdminPageHeader
          title="Support ticket"
          breadcrumbs={[{ label: "Support", href: "/admin/support" }, { label: "Loading…" }]}
        />
        <Panel>
          <div className="space-y-3 p-4">
            <Skeleton className="h-6 w-48 max-w-full" />
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        </Panel>
      </>
    );
  }

  return (
    <>
      <AdminPageHeader
        title={SUPPORT_TOPIC_LABELS[record.topic] ?? record.topic}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusPill status={record.status} />
            {record.linked ? (
              <span className="text-xs text-[var(--cardamom)]">linked account</span>
            ) : (
              <span className="text-xs text-muted-foreground">anonymous ticket</span>
            )}
            <span className="text-xs text-muted-foreground">filed {formatRelative(record.created_at)}</span>
          </span>
        }
        breadcrumbs={[{ label: "Support", href: "/admin/support" }, { label: record.contact_email }]}
        onRefresh={ticket.refetch}
        refreshing={ticket.refreshing}
      />

      <Panel title="Message">
        <div className="space-y-4 p-4">
          <p className="whitespace-pre-wrap text-sm">{record.message}</p>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <KeyValue label="Contact">{record.contact_email}</KeyValue>
            <KeyValue label="Filed at">{formatDateTime(record.created_at)}</KeyValue>
            <KeyValue label="Last change">{formatDateTime(record.updated_at)}</KeyValue>
            <KeyValue label="Replies">{record.replies_count}</KeyValue>
          </dl>
        </div>
      </Panel>

      {record.account && (
        <Panel
          title="Linked account"
          description="The contact address resolved to this account. Context only — it is not a proof of who sent the message."
          actions={
            record.account.href ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href={record.account.href}>
                  Open <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </Link>
              </Button>
            ) : undefined
          }
        >
          <dl className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
            <KeyValue label="Email">{record.account.email}</KeyValue>
            <KeyValue label="Name">{record.account.name ?? "—"}</KeyValue>
            <KeyValue label="Account type">
              <span className="capitalize">{record.account.role}</span>
            </KeyValue>
            <KeyValue label="Two-factor">
              {record.account.two_factor_enabled ? "Enabled" : "Off — replies go by email only"}
            </KeyValue>
            {record.account.suspended && <KeyValue label="Suspended">Yes</KeyValue>}
            {record.account.deleted && <KeyValue label="Deleted">Yes</KeyValue>}
          </dl>
        </Panel>
      )}

      <Panel
        title="Conversation"
        description="What has been said so far. Replies marked 'stored only' can be read by the sender in the widget after a 2FA proof."
      >
        <div className="space-y-3 p-4">
          {record.replies.length === 0 ? (
            <p className="text-sm text-muted-foreground">No replies yet.</p>
          ) : (
            record.replies.map((entry) => (
              <div key={entry.id} className="rounded-lg border border-border/70 bg-background/40 px-3 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Admin reply
                  </span>
                  <span
                    className={
                      entry.email_sent
                        ? "inline-flex items-center gap-1 text-[11px] text-[var(--cardamom)]"
                        : "inline-flex items-center gap-1 text-[11px] text-muted-foreground"
                    }
                  >
                    <Mail className="h-3 w-3" aria-hidden />
                    {entry.email_sent ? "delivered by email" : "stored only"}
                  </span>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-sm">{entry.body}</p>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {formatDateTime(entry.created_at)}
                </p>
              </div>
            ))
          )}
        </div>
      </Panel>

      {canManage && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Reply" description="Answer the sender.">
            <div className="space-y-3 p-4">
              <div className="space-y-1.5">
                <Label htmlFor="ticket-reply">
                  Reply<span className="ml-1 text-muted-foreground">(required)</span>
                </Label>
                <Textarea
                  id="ticket-reply"
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  rows={5}
                  maxLength={2000}
                  placeholder="What has been done, or what should the user check next? This reaches the contact address when delivery is configured."
                />
                <p className="text-xs text-muted-foreground">
                  Plain text only. Every reply is stored; the sender reads it in the
                  widget with a 2FA proof, and by email when delivery succeeds.
                </p>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  id="email-copy"
                  checked={emailCopy}
                  onCheckedChange={(checked) => setEmailCopy(checked === true)}
                />
                <span className="flex min-w-0 items-center gap-1">
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="min-w-0 truncate">Also send to {record.contact_email}</span>
                </span>
              </label>
              <Button
                size="sm"
                onClick={sendReply}
                disabled={pendingReply || reply.trim().length < 2}
                className="w-full"
              >
                <Send className="h-3.5 w-3.5" aria-hidden />
                {pendingReply ? "Sending…" : "Send reply"}
              </Button>
            </div>
          </Panel>

          <Panel title="Change status" description="Only transitions the platform accepts are offered.">
            <div className="space-y-4 p-4">
              {record.allowed_status_transitions.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No further transition is defined from {STATUS_LABEL[record.status].toLowerCase()}.
                </p>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="next-status">New status</Label>
                    <Select
                      value={nextStatus || undefined}
                      onValueChange={(value) => {
                        setNextStatus(value as SupportStatus);
                        setReason("");
                      }}
                    >
                      <SelectTrigger id="next-status">
                        <SelectValue placeholder="Choose a status" />
                      </SelectTrigger>
                      <SelectContent>
                        {record.allowed_status_transitions.map((candidate) => (
                          <SelectItem key={candidate} value={candidate}>
                            {STATUS_LABEL[candidate]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="status-reason">
                      Reason<span className="ml-1 text-muted-foreground">(recorded in the audit trail)</span>
                    </Label>
                    <Textarea
                      id="status-reason"
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      rows={2}
                      placeholder="Why is the ticket moving?"
                    />
                  </div>
                  <Button
                    size="sm"
                    onClick={applyStatus}
                    disabled={!nextStatus || pendingStatus || reason.trim().length < 3}
                    className="w-full"
                  >
                    {pendingStatus
                      ? "Applying…"
                      : `Mark as ${nextStatus ? STATUS_LABEL[nextStatus].toLowerCase() : "…"}`}
                  </Button>
                </>
              )}
              <Separator />
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                Replies and status changes are recorded in the audit log; message
                content is not copied into it.
              </p>
            </div>
          </Panel>
        </div>
      )}
    </>
  );
}
