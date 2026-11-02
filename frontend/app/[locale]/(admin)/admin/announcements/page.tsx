"use client";

/**
 * Announcements.
 *
 * Drafting and sending are separate steps. A draft reaches nobody; publishing
 * inserts a real notification for every account in the audience, which is why the
 * recipient count is shown before sending and recorded afterwards as the number
 * actually created.
 *
 * A published announcement cannot be deleted. It has already been delivered, and
 * offering a delete button would imply a retraction the platform cannot perform.
 */

import * as React from "react";
import { toast } from "sonner";
import { Bell, Send, Trash2, Users } from "lucide-react";

import { adminApi, type Announcement } from "@/lib/admin";
import { useQueryState } from "@/components/admin/useQueryState";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import { ConfirmDialog } from "@/components/admin/dialogs";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  Panel,
  SEVERITY_STYLES,
  StatusPill,
  formatDateTime,
  formatRelative,
} from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/* Tones come from the shared severity palette in primitives (the local
   hand-copied map used to be one of two divergent copies). */
const SEVERITY_STYLE = SEVERITY_STYLES;

/** Server-driven page size. The list is paginated server-side so the history
 *  never truncates silently beyond one fetch. */
const PAGE_SIZE = 25;

export default function AdminAnnouncementsPage() {
  const canSend = useHasPermission("announcements.send");

  const query = useQueryState();
  const page = query.getNumber("page", 1);

  const announcements = useAdminResource(
    (signal) => adminApi.listAnnouncements({ page, page_size: PAGE_SIZE }),
    [page],
  );
  const audiences = useAdminResource((signal) => adminApi.listAudiences(), [], { enabled: canSend });

  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [audience, setAudience] = React.useState<Announcement["audience"]>("all");
  const [severity, setSeverity] = React.useState<Announcement["severity"]>("info");
  const [pending, setPending] = React.useState<null | "draft" | "send">(null);
  const [publishTarget, setPublishTarget] = React.useState<Announcement | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<Announcement | null>(null);

  const selectedAudience = audiences.data?.items.find((entry) => entry.audience === audience);

  const handleCreate = React.useCallback(
    async (publishImmediately: boolean) => {
      if (title.trim().length === 0) {
        toast.error("A title is required.");
        return;
      }
      if (body.trim().length === 0) {
        toast.error("A message body is required.");
        return;
      }

      setPending(publishImmediately ? "send" : "draft");
      try {
        const created = await adminApi.createAnnouncement({
          title: title.trim(),
          body: body.trim(),
          audience,
          severity,
        });

        if (publishImmediately) {
          const sent = await adminApi.publishAnnouncement(created.id);
          toast.success(`Sent to ${sent.recipient_count.toLocaleString()} recipients.`);
        } else {
          toast.success("Draft saved.", { description: "Nobody has been notified yet." });
        }

        setTitle("");
        setBody("");
        announcements.refetch();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not save the announcement.");
      } finally {
        setPending(null);
      }
    },
    [title, body, audience, severity, announcements],
  );

  const handlePublish = React.useCallback(async () => {
    if (!publishTarget) return;
    const sent = await adminApi.publishAnnouncement(publishTarget.id);
    toast.success(`Sent to ${sent.recipient_count.toLocaleString()} recipients.`);
    announcements.refetch();
  }, [publishTarget, announcements]);

  const handleDelete = React.useCallback(async () => {
    if (!deleteTarget) return;
    await adminApi.deleteAnnouncement(deleteTarget.id);
    toast.success("Draft deleted.");
    announcements.refetch();
  }, [deleteTarget, announcements]);

  return (
    <>
      <AdminPageHeader
        title="Announcements"
        description="Send a notification to everyone, or to one audience. Delivery is real: each recipient gets a notification."
        onRefresh={() => {
          announcements.refetch();
          audiences.refetch();
        }}
        refreshing={announcements.refreshing}
      />

      {canSend && (
        <Panel
          title="Compose"
          description="Write it, check the audience size, then decide whether to send now or save a draft."
        >
          <div className="grid gap-5 p-4 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="announcement-title">
                  Title<span className="ml-1 text-muted-foreground">(required)</span>
                </Label>
                <Input
                  id="announcement-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={200}
                  placeholder="Short and specific."
                />
                <p className="text-xs text-muted-foreground">{title.length}/200</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="announcement-body">
                  Message<span className="ml-1 text-muted-foreground">(required)</span>
                </Label>
                <Textarea
                  id="announcement-body"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={5}
                  placeholder="What is changing, and what the reader should do about it."
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="announcement-audience">Audience</Label>
                  <Select
                    value={audience}
                    onValueChange={(value) => setAudience(value as Announcement["audience"])}
                  >
                    <SelectTrigger id="announcement-audience">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {(audiences.data?.items ?? []).map((entry) => (
                        <SelectItem key={entry.audience} value={entry.audience}>
                          {entry.label} ({entry.recipient_count.toLocaleString()})
                        </SelectItem>
                      ))}
                      {!audiences.data && (
                        <>
                          <SelectItem value="all">Everyone</SelectItem>
                          <SelectItem value="farmers">Farmers only</SelectItem>
                          <SelectItem value="traders">Traders only</SelectItem>
                          <SelectItem value="admins">Administrators only</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="announcement-severity">Severity</Label>
                  <Select
                    value={severity}
                    onValueChange={(value) => setSeverity(value as Announcement["severity"])}
                  >
                    <SelectTrigger id="announcement-severity">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="info">Information</SelectItem>
                      <SelectItem value="warning">Warning</SelectItem>
                      <SelectItem value="critical">Critical</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => handleCreate(false)}
                  disabled={pending !== null}
                >
                  {pending === "draft" ? "Saving…" : "Save as draft"}
                </Button>
                <Button size="sm" onClick={() => handleCreate(true)} disabled={pending !== null}>
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  {pending === "send" ? "Sending…" : "Send now"}
                </Button>
                {selectedAudience && (
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Users className="h-3.5 w-3.5" aria-hidden />
                    Will reach {selectedAudience.recipient_count.toLocaleString()} account
                    {selectedAudience.recipient_count === 1 ? "" : "s"}.
                  </span>
                )}
              </div>
            </div>

            {/* Live preview so the composer sees what a recipient sees. */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Preview</p>
              <div
                className={cn(
                  "rounded-xl border p-4",
                  SEVERITY_STYLE[severity] ?? "border-border bg-background",
                )}
              >
                <div className="flex items-center gap-2">
                  <Bell className="h-4 w-4 text-muted-foreground" aria-hidden />
                  <span className="text-sm font-medium">
                    {title.trim() || "Announcement title"}
                  </span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                  {body.trim() || "The message body appears here."}
                </p>
              </div>
              <p className="text-xs text-muted-foreground">
                Delivered as a notification, the same way every other notification reaches a user.
                Once sent, it cannot be recalled from anyone&apos;s notification list.
              </p>
            </div>
          </div>
        </Panel>
      )}

      <Panel title="History" description="Every announcement, sent or drafted.">
        {announcements.error ? (
          <ErrorState error={announcements.error} onRetry={announcements.refetch} />
        ) : announcements.loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        ) : (announcements.data?.items.length ?? 0) === 0 ? (
          <EmptyState
            title="Nothing has been announced yet"
            description="Drafts and sent announcements both appear here."
            icon={<Bell className="h-6 w-6" />}
          />
        ) : (
          <ul className="divide-y divide-border">
            {announcements.data!.items.map((entry) => (
              <li key={entry.id} className="px-4 py-3">
                <div className="flex flex-wrap items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{entry.title}</span>
                      <StatusPill status={entry.published ? "success" : "draft"} label={entry.published ? "Sent" : "Draft"} />
                      <StatusPill status={entry.severity} />
                      <span className="text-xs text-muted-foreground">{entry.audience_label}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{entry.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {entry.created_by ? `by ${entry.created_by} · ` : ""}
                      {entry.published && entry.published_at
                        ? `sent ${formatDateTime(entry.published_at)} to ${entry.recipient_count.toLocaleString()} recipients`
                        : `drafted ${formatRelative(entry.created_at)}`}
                    </p>
                  </div>

                  {canSend && (
                    <div className="flex shrink-0 items-center gap-2">
                      {!entry.published && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setPublishTarget(entry)}>
                            <Send className="mr-1.5 h-3.5 w-3.5" />
                            Send
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="px-2 text-destructive hover:text-destructive"
                            aria-label="Delete draft"
                            onClick={() => setDeleteTarget(entry)}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {announcements.data && announcements.data.total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {announcements.data.total === 1
                ? "1 announcement"
                : `${(announcements.data.page - 1) * announcements.data.page_size + 1}–${Math.min(
                    announcements.data.page * announcements.data.page_size,
                    announcements.data.total,
                  )} of ${announcements.data.total.toLocaleString()}`}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={!announcements.data.has_previous}
                aria-label="Previous page of announcements"
                onClick={() => query.patch({ page: announcements.data!.page - 1 }, { push: true })}
              >
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={!announcements.data.has_next}
                aria-label="Next page of announcements"
                onClick={() => query.patch({ page: announcements.data!.page + 1 }, { push: true })}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={publishTarget !== null}
        onOpenChange={(open) => !open && setPublishTarget(null)}
        title={`Send “${publishTarget?.title ?? ""}” now?`}
        description={`This will notify ${publishTarget?.audience_label.toLowerCase() ?? "the audience"}. It cannot be recalled once sent.`}
        confirmLabel="Send announcement"
        destructive={false}
        onConfirm={handlePublish}
      />

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete the draft “${deleteTarget?.title ?? ""}”?`}
        description="It has not been sent to anyone, so nothing is withdrawn."
        confirmLabel="Delete draft"
        onConfirm={handleDelete}
      />
    </>
  );
}
