"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { usePushNotifications } from "@/hooks/usePushNotifications";

type EmailPrefs = Record<string, boolean>;

const EMAIL_LABELS: Array<[keyof EmailPrefs, string]> = [
  ["welcome_enabled", "Welcome emails"],
  ["bid_notifications_enabled", "Bid updates"],
  ["message_notifications_enabled", "Message notifications"],
  ["admin_announcements_enabled", "Service announcements"],
];

export function NotificationPreferences() {
  const [prefs, setPrefs] = useState<EmailPrefs>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const push = usePushNotifications(Boolean(prefs.message_notifications_enabled));

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/email/preferences", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((data) => {
        if (!cancelled) setPrefs(data);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setSaving(true);
    setMessage("");
    try {
      const res = await fetch("/api/email/preferences", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      });
      setMessage(res.ok ? "Preferences saved." : "Could not save preferences.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <p className="text-sm text-[var(--text-muted)]">Loading preferences…</p>;

  return (
    <div className="surface rounded-2xl p-6 space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-[var(--text-primary)]">Email notifications</h2>
        <p className="text-sm text-[var(--text-muted)] mt-1">
          Security and verification emails are always sent and cannot be disabled.
        </p>
      </div>

      <div className="space-y-3">
        {EMAIL_LABELS.map(([key, label]) => (
          <label key={key} className="flex items-center justify-between gap-4 text-sm">
            <span>{label}</span>
            <input
              type="checkbox"
              checked={prefs[key] !== false}
              onChange={(e) => setPrefs((p) => ({ ...p, [key]: e.target.checked }))}
              className="h-4 w-4 accent-[var(--primary)]"
            />
          </label>
        ))}
      </div>

      <div className="border-t border-[var(--border-color)] pt-4 space-y-3">
        <div className="flex items-center justify-between gap-4 text-sm">
          <span>Browser push notifications</span>
          {push.supported ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={push.busy}
              onClick={() => (push.subscribed ? push.disable() : push.enable())}
            >
              {push.subscribed ? "Disable" : "Enable"}
            </Button>
          ) : (
            <span className="text-xs text-[var(--text-muted)]">Not supported by this browser</span>
          )}
        </div>
      </div>

      {message && <p className="text-sm text-[var(--text-muted)]">{message}</p>}

      <Button type="button" onClick={save} disabled={saving} className="w-full">
        {saving ? "Saving…" : "Save preferences"}
      </Button>
    </div>
  );
}
