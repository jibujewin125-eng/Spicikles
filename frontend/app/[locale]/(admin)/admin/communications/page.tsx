"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminPageHeader } from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

type Overview = { total: number; sent_today: number; by_status: Record<string, number> };
type EmailRow = {
  id: string;
  recipient: string;
  sender: string;
  email_type: string;
  subject: string;
  status: string;
  resend_email_id: string | null;
  safe_error_message: string | null;
  created_at: string;
};
type AlertRow = {
  id: string;
  alert_type: string;
  severity: string;
  title: string;
  body: string;
  status: string;
  created_at: string;
};
type IssueRow = {
  id: string;
  category: string;
  title: string;
  status: string;
  severity: string;
  created_at: string;
};

const STATUS_STYLE: Record<string, string> = {
  delivered: "text-[#16a34a]",
  sent: "text-[#16a34a]",
  failed: "text-red-500",
  bounced: "text-red-500",
  complained: "text-amber-500",
};

export default function CommunicationsPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [logs, setLogs] = useState<EmailRow[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [issues, setIssues] = useState<IssueRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [o, l, a, i] = await Promise.all([
        api.get<Overview>("/admin/communications/email/overview"),
        api.get<{ items: EmailRow[] }>("/admin/communications/email/logs?page_size=25"),
        api.get<{ items: AlertRow[] }>("/admin/communications/alerts?page_size=10"),
        api.get<{ items: IssueRow[] }>("/admin/communications/issue-reports?page_size=10"),
      ]);
      setOverview(o);
      setLogs(l.items || []);
      setAlerts(a.items || []);
      setIssues(i.items || []);
    } catch (err: any) {
      setError(err?.message || "Could not load communication data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Defer the first load off the effect body to avoid a cascading render.
    void Promise.resolve().then(() => load());
  }, [load]);

  const acknowledge = async (id: string) => {
    await api.patch(`/admin/communications/alerts/${id}`, { status: "acknowledged" });
    await load();
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Communications"
        description="Email delivery, system alerts and issue reports. No authentication secrets are shown here."
      />

      {error && <p className="text-sm text-red-500">{error}</p>}
      <div className="flex justify-end">
        <Button type="button" size="sm" variant="outline" onClick={load} disabled={loading}>
          Refresh
        </Button>
      </div>

      {overview && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            ["Total emails", overview.total],
            ["Sent today", overview.sent_today],
            ["Delivered", overview.by_status.delivered || 0],
            ["Failed / bounced", (overview.by_status.failed || 0) + (overview.by_status.bounced || 0)],
          ].map(([label, value]) => (
            <div key={label as string} className="surface rounded-2xl p-4">
              <p className="text-xs uppercase tracking-wider text-[var(--text-muted)]">{label as string}</p>
              <p className="text-2xl font-semibold mt-2">{value as number}</p>
            </div>
          ))}
        </div>
      )}

      <section className="surface rounded-2xl p-6">
        <h2 className="text-lg font-semibold mb-4">Email activity</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[var(--text-muted)] text-xs uppercase tracking-wider">
              <tr>
                <th className="pb-2">Recipient</th>
                <th className="pb-2">Type</th>
                <th className="pb-2">Subject</th>
                <th className="pb-2">Status</th>
                <th className="pb-2">When</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((row) => (
                <tr key={row.id} className="border-t border-[var(--border-color)]">
                  <td className="py-2 pr-3">{row.recipient}</td>
                  <td className="py-2 pr-3">{row.email_type}</td>
                  <td className="py-2 pr-3 max-w-xs truncate">{row.subject}</td>
                  <td className={`py-2 pr-3 ${STATUS_STYLE[row.status] || ""}`}>{row.status}</td>
                  <td className="py-2 pr-3 text-[var(--text-muted)]">
                    {new Date(row.created_at).toLocaleString()}
                  </td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={5} className="py-4 text-[var(--text-muted)]">No email activity yet.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface rounded-2xl p-6">
        <h2 className="text-lg font-semibold mb-4">System alerts</h2>
        <div className="space-y-3">
          {alerts.map((alert) => (
            <div key={alert.id} className="border border-[var(--border-color)] rounded-xl p-4 flex items-start justify-between gap-4">
              <div>
                <p className="font-medium">{alert.title}</p>
                <p className="text-sm text-[var(--text-muted)] mt-1">{alert.body}</p>
                <p className="text-xs text-[var(--text-muted)] mt-1">
                  {alert.severity} · {alert.status} · {new Date(alert.created_at).toLocaleString()}
                </p>
              </div>
              {alert.status === "open" && (
                <Button type="button" size="sm" variant="outline" onClick={() => acknowledge(alert.id)}>
                  Acknowledge
                </Button>
              )}
            </div>
          ))}
          {alerts.length === 0 && <p className="text-sm text-[var(--text-muted)]">No active alerts.</p>}
        </div>
      </section>

      <section className="surface rounded-2xl p-6">
        <h2 className="text-lg font-semibold mb-4">Issue reports</h2>
        <div className="space-y-3">
          {issues.map((issue) => (
            <div key={issue.id} className="border border-[var(--border-color)] rounded-xl p-4">
              <p className="font-medium">{issue.title}</p>
              <p className="text-xs text-[var(--text-muted)] mt-1">
                {issue.category} · {issue.severity} · {issue.status} ·{" "}
                {new Date(issue.created_at).toLocaleString()}
              </p>
            </div>
          ))}
          {issues.length === 0 && <p className="text-sm text-[var(--text-muted)]">No issue reports yet.</p>}
        </div>
      </section>
    </div>
  );
}
