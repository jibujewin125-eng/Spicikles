"use client";

/**
 * One report, and the workflow for resolving it.
 *
 * Status changes are constrained by the transitions the backend will accept, and
 * this page offers only those — an operator is never shown a move that will be
 * refused. Resolving requires a written resolution, which is what makes the
 * outcome reviewable later; other transitions take an optional note.
 *
 * Notes are internal. A report's notes are never shown to the person who filed
 * it, and the page says so, because a reviewer writing a note needs to know
 * whether the subject can read it.
 */

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeft, Lock, Send, UserCheck } from "lucide-react";

import { adminApi, type ReportStatus } from "@/lib/admin";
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
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<ReportStatus, string> = {
  open: "Open",
  investigating: "Investigating",
  awaiting_info: "Awaiting information",
  resolved: "Resolved",
  closed: "Closed",
};

export default function AdminReportDetailPage() {
  const params = useParams<{ reportId: string }>();
  const router = useRouter();
  const reportId = params.reportId;

  const canManage = useHasPermission("reports.manage");

  const report = useAdminResource((signal) => adminApi.getReport(reportId), [reportId], {
    enabled: Boolean(reportId),
  });
  const assignees = useAdminResource((signal) => adminApi.listReportAssignees(), [], { enabled: canManage });

  const [nextStatus, setNextStatus] = React.useState<ReportStatus | "">("");
  const [resolution, setResolution] = React.useState("");
  const [note, setNote] = React.useState("");
  const [assignee, setAssignee] = React.useState("");
  const [pending, setPending] = React.useState<null | "status" | "note" | "assign">(null);

  const record = report.data;
  const [lastStatusContext, setLastStatusContext] = React.useState({ record, nextStatus });

  if (record !== lastStatusContext.record || nextStatus !== lastStatusContext.nextStatus) {
    setLastStatusContext({ record, nextStatus });
    if (record && nextStatus === "") {
      const first = record.allowed_transitions[0];
      if (first) setNextStatus(first);
    }
  }

  const handleStatusChange = React.useCallback(async () => {
    if (!nextStatus) return;
    const needsResolution = nextStatus === "resolved";
    if (needsResolution && resolution.trim().length < 5) {
      toast.error("A resolution of at least 5 characters is required to resolve a report.");
      return;
    }
    setPending("status");
    try {
      await adminApi.updateReportStatus(reportId, {
        status: nextStatus,
        resolution: needsResolution ? resolution.trim() : undefined,
        reason: needsResolution ? undefined : `Status changed to ${STATUS_LABEL[nextStatus]}`,
      });
      toast.success(`Report marked ${STATUS_LABEL[nextStatus].toLowerCase()}.`);
      setResolution("");
      setNextStatus("");
      report.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not change the status.");
    } finally {
      setPending(null);
    }
  }, [reportId, nextStatus, resolution, report]);

  const handleAddNote = React.useCallback(async () => {
    if (note.trim().length < 3) {
      toast.error("A note needs at least 3 characters.");
      return;
    }
    setPending("note");
    try {
      await adminApi.addReportNote(reportId, { body: note.trim() });
      toast.success("Note added.");
      setNote("");
      report.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not add the note.");
    } finally {
      setPending(null);
    }
  }, [reportId, note, report]);

  const handleAssign = React.useCallback(
    async (value: string) => {
      setPending("assign");
      try {
        await adminApi.assignReport(reportId, {
          assigned_to: value === "unassigned" ? "none" : value,
        });
        toast.success(value === "unassigned" ? "Report unassigned." : "Report assigned.");
        report.refetch();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not assign the report.");
      } finally {
        setPending(null);
      }
    },
    [reportId, report],
  );

  if (report.error) {
    return (
      <>
        <AdminPageHeader
          title="Report"
          breadcrumbs={[{ label: "Reports", href: "/admin/reports" }, { label: "Detail" }]}
        />
        <Panel>
          <ErrorState error={report.error} onRetry={report.refetch} />
        </Panel>
      </>
    );
  }

  if (report.loading || !record) {
    return (
      <>
        <AdminPageHeader
          title="Report"
          breadcrumbs={[{ label: "Reports", href: "/admin/reports" }, { label: "Loading…" }]}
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

  const subjectHref = record.subject?.href ?? null;

  return (
    <>
      <AdminPageHeader
        title={record.category.replace(/_/g, " ")}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusPill status={record.status} />
            <StatusPill status={record.severity} />
            <span className="text-xs text-muted-foreground">
              filed {formatRelative(record.created_at)}
            </span>
          </span>
        }
        breadcrumbs={[
          { label: "Reports", href: "/admin/reports" },
          { label: record.category.replace(/_/g, " ") },
        ]}
        onRefresh={report.refetch}
        refreshing={report.refreshing}
      />

      <Panel title="Reported">
        <div className="space-y-4 p-4">
          <p className="whitespace-pre-wrap text-sm">{record.description}</p>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <KeyValue label="Filed by">{record.reporter?.email ?? "unavailable"}</KeyValue>
            <KeyValue label="Filed at">{formatDateTime(record.created_at)}</KeyValue>
            <KeyValue label="Owner">{record.assigned_to?.email ?? "Unassigned"}</KeyValue>
            <KeyValue label="Last change">{formatDateTime(record.updated_at)}</KeyValue>
          </dl>
          {record.resolution && (
            <div className="rounded-lg border border-[var(--cardamom)]/30 bg-[var(--cardamom)]/10 px-3 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Resolution
              </p>
              <p className="mt-1 text-sm">{record.resolution}</p>
              {record.resolved_at && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Recorded {formatDateTime(record.resolved_at)}
                </p>
              )}
            </div>
          )}
        </div>
      </Panel>

      {record.subject && (
        <Panel
          title="About"
          description="The thing that was reported."
          actions={
            subjectHref ? (
              <Button variant="ghost" size="sm" asChild>
                <Link href={subjectHref}>Open</Link>
              </Button>
            ) : undefined
          }
        >
          <dl className="grid grid-cols-2 gap-4 p-4 sm:grid-cols-4">
            <KeyValue label="Type">
              <span className="capitalize">{record.subject.type.replace(/_/g, " ")}</span>
            </KeyValue>
            <KeyValue label="Subject">{record.subject.label}</KeyValue>
            {record.subject.email && <KeyValue label="Email">{record.subject.email}</KeyValue>}
            {record.subject.role && (
              <KeyValue label="Account type">
                <span className="capitalize">{record.subject.role}</span>
              </KeyValue>
            )}
            {record.subject.commodity && (
              <KeyValue label="Commodity">
                <span className="capitalize">{record.subject.commodity.replace(/_/g, " ")}</span>
              </KeyValue>
            )}
            {record.subject.quantity_kg != null && (
              <KeyValue label="Quantity">{record.subject.quantity_kg.toLocaleString()} kg</KeyValue>
            )}
            {record.subject.status && (
              <KeyValue label="Status">
                <StatusPill status={record.subject.status} />
              </KeyValue>
            )}
          </dl>
        </Panel>
      )}

      {canManage && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Panel
            title="Change status"
            description="Only transitions the platform accepts are offered."
          >
            <div className="space-y-4 p-4">
              {record.allowed_transitions.length === 0 ? (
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
                        setNextStatus(value as ReportStatus);
                        setResolution("");
                      }}
                    >
                      <SelectTrigger id="next-status">
                        <SelectValue placeholder="Choose a status" />
                      </SelectTrigger>
                      <SelectContent>
                        {record.allowed_transitions.map((candidate) => (
                          <SelectItem key={candidate} value={candidate}>
                            {STATUS_LABEL[candidate]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {nextStatus === "resolved" && (
                    <div className="space-y-1.5">
                      <Label htmlFor="resolution">
                        Resolution<span className="ml-1 text-muted-foreground">(required)</span>
                      </Label>
                      <Textarea
                        id="resolution"
                        value={resolution}
                        onChange={(event) => setResolution(event.target.value)}
                        rows={3}
                        placeholder="What was decided, and on what basis? This is the lasting record."
                      />
                      <p className="text-xs text-muted-foreground">
                        At least 5 characters. The resolution is stored on the report and appears in
                        the audit trail.
                      </p>
                    </div>
                  )}

                  <Button
                    size="sm"
                    onClick={handleStatusChange}
                    disabled={!nextStatus || pending === "status"}
                    className="w-full"
                  >
                    {pending === "status" ? "Applying…" : `Mark as ${nextStatus ? STATUS_LABEL[nextStatus].toLowerCase() : "…"}`}
                  </Button>
                </>
              )}

              <Separator />

              <div className="space-y-1.5">
                <Label htmlFor="assignee">Owner</Label>
                <Select
                  value={record.assigned_to?.id ?? "unassigned"}
                  onValueChange={handleAssign}
                  disabled={pending === "assign"}
                >
                  <SelectTrigger id="assignee">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {(assignees.data?.items ?? []).map((member) => (
                      <SelectItem key={member.id} value={member.id}>
                        {member.email}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <UserCheck className="h-3 w-3" aria-hidden />
                  Assigning records who is accountable for the outcome.
                </p>
              </div>
            </div>
          </Panel>

          <Panel
            title="Investigation notes"
            description="Internal only. Never shown to the person who filed the report."
          >
            <div className="space-y-3 p-4">
              <div className="space-y-1.5">
                <Label htmlFor="note">Add a note</Label>
                <Textarea
                  id="note"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  rows={3}
                  placeholder="What you checked, what you found, what you decided."
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleAddNote}
                  disabled={pending === "note" || note.trim().length < 3}
                >
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  {pending === "note" ? "Adding…" : "Add note"}
                </Button>
              </div>

              <Separator />

              {record.notes.length === 0 ? (
                <p className="text-sm text-muted-foreground">No notes have been written yet.</p>
              ) : (
                <ul className="space-y-2">
                  {record.notes.map((entry) => (
                    <li
                      key={entry.id}
                      className={cn(
                        "rounded-lg border px-3 py-2",
                        entry.is_internal ? "border-border bg-background" : "border-[var(--turmeric)]/30 bg-[var(--turmeric)]/10",
                      )}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <Lock className="h-3 w-3" aria-hidden />
                        {entry.is_internal ? "Internal note" : "Shared note"}
                        <span>·</span>
                        <time>{formatRelative(entry.created_at)}</time>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap text-sm">{entry.body}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>
        </div>
      )}

      {!canManage && (
        <div className="rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          Your administrative role can read reports but not change them. Status changes and notes
          require the reports permission.
        </div>
      )}

      <div className="flex items-center gap-2 pt-1">
        <Separator className="flex-1" />
        <Button variant="ghost" size="sm" onClick={() => router.push("/admin/reports")}>
          <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
          All reports
        </Button>
        <Separator className="flex-1" />
      </div>
    </>
  );
}
