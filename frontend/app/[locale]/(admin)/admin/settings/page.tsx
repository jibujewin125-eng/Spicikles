"use client";

/**
 * Platform settings.
 *
 * Each setting carries its own type, so the control that edits it is chosen from
 * the data rather than from a hardcoded list — a setting added to the database
 * becomes editable here without a frontend change.
 *
 * Saving sends the version the page was rendered from. If someone else changed
 * the value in the meantime the write is refused, and the page says so plainly
 * rather than silently overwriting their change. That is the whole point of the
 * version: two administrators editing the same setting is a real scenario.
 */

import * as React from "react";
import { toast } from "sonner";
import { Check, Lock, Pencil, RotateCcw } from "lucide-react";

import { adminApi, type PlatformSetting } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import {
  AdminPageHeader,
  ErrorState,
  Panel,
  formatRelative,
} from "@/components/admin/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

const CATEGORY_LABEL: Record<string, string> = {
  platform: "Platform",
  marketplace: "Marketplace",
  verification: "Verification",
  security: "Security",
  general: "General",
};

/** Turn a dotted key into a readable label: `marketplace.bid_max_active_days`. */
function settingLabel(key: string): string {
  const leaf = key.split(".").pop() ?? key;
  return leaf
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export default function AdminSettingsPage() {
  const canUpdate = useHasPermission("settings.update");
  const settings = useAdminResource((signal) => adminApi.listSettings(), []);

  const [editing, setEditing] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState<string>("");
  const [saving, setSaving] = React.useState(false);

  const beginEdit = React.useCallback((setting: PlatformSetting) => {
    setEditing(setting.key);
    setDraft(
      setting.value_type === "json" || setting.value_type === "string"
        ? typeof setting.value === "string"
          ? setting.value
          : JSON.stringify(setting.value, null, 2)
        : String(setting.value),
    );
  }, []);

  const commit = React.useCallback(
    async (setting: PlatformSetting) => {
      let value: unknown;

      if (setting.value_type === "integer") {
        const parsed = Number.parseInt(draft, 10);
        if (!Number.isFinite(parsed)) {
          toast.error("That setting expects a whole number.");
          return;
        }
        value = parsed;
      } else if (setting.value_type === "boolean") {
        value = draft === "true";
      } else if (setting.value_type === "json") {
        try {
          value = JSON.parse(draft);
        } catch {
          toast.error("That setting expects valid JSON.");
          return;
        }
      } else {
        value = draft;
      }

      setSaving(true);
      try {
        const result = await adminApi.updateSetting(setting.key, {
          value,
          // The version this page rendered from. If it no longer matches, the
          // write is refused instead of clobbering a concurrent change.
          expected_version: setting.version,
          reason: `Updated ${setting.key} from the console`,
        });
        toast.success("Setting saved.", { description: `Now at version ${result.version}.` });
        setEditing(null);
        settings.refetch();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not save the setting.", {
          description:
            (error as { status?: number }).status === 409
              ? "Someone else changed this setting. Reload to see the current value before saving."
              : undefined,
        });
        if ((error as { status?: number }).status === 409) settings.refetch();
      } finally {
        setSaving(false);
      }
    },
    [draft, settings],
  );

  const byCategory = React.useMemo(() => {
    const groups = new Map<string, PlatformSetting[]>();
    for (const setting of settings.data?.items ?? []) {
      const list = groups.get(setting.category) ?? [];
      list.push(setting);
      groups.set(setting.category, list);
    }
    return Array.from(groups.entries());
  }, [settings.data]);

  return (
    <>
      <AdminPageHeader
        title="Platform settings"
        description="Values the running application reads. A change takes effect without a redeploy."
        onRefresh={settings.refetch}
        refreshing={settings.refreshing}
      />

      {!canUpdate && (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            Your administrative role can read settings but not change them. Editing requires the
            settings permission.
          </span>
        </div>
      )}

      {settings.error ? (
        <Panel>
          <ErrorState error={settings.error} onRetry={settings.refetch} />
        </Panel>
      ) : settings.loading ? (
        <Panel>
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
        </Panel>
      ) : (
        byCategory.map(([category, items]) => (
          <Panel
            key={category}
            title={CATEGORY_LABEL[category] ?? category}
            description={`${items.length} setting${items.length === 1 ? "" : "s"}`}
          >
            <ul className="divide-y divide-border">
              {items.map((setting) => {
                const isEditing = editing === setting.key;
                return (
                  <li key={setting.key} className="px-4 py-3">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{settingLabel(setting.key)}</span>
                          <Badge variant="secondary" className="text-[10px]">
                            {setting.value_type}
                          </Badge>
                          {setting.is_public && (
                            <Badge variant="outline" className="text-[10px]">
                              Public
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          {setting.key}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">{setting.description}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {isEditing ? (
                          <>
                            {setting.value_type === "boolean" ? (
                              <div className="flex items-center gap-2">
                                <Switch
                                  checked={draft === "true"}
                                  onCheckedChange={(checked) => setDraft(String(checked))}
                                  disabled={saving}
                                  aria-label={settingLabel(setting.key)}
                                />
                                <span className="text-xs text-muted-foreground">
                                  {draft === "true" ? "On" : "Off"}
                                </span>
                              </div>
                            ) : setting.value_type === "json" ? (
                              <Textarea
                                value={draft}
                                onChange={(event) => setDraft(event.target.value)}
                                rows={4}
                                className="w-full font-mono text-xs sm:w-72"
                                disabled={saving}
                                aria-label={settingLabel(setting.key)}
                              />
                            ) : (
                              <Input
                                type={setting.value_type === "integer" ? "number" : "text"}
                                value={draft}
                                onChange={(event) => setDraft(event.target.value)}
                                className="w-full sm:w-48"
                                disabled={saving}
                                aria-label={settingLabel(setting.key)}
                              />
                            )}
                            <Button
                              size="sm"
                              className="h-8 px-2"
                              onClick={() => commit(setting)}
                              disabled={saving}
                              aria-label="Save"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-2"
                              onClick={() => setEditing(null)}
                              disabled={saving}
                              aria-label="Cancel"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          </>
                        ) : (
                          <>
                            <span
                              className={cn(
                                "max-w-[24rem] truncate rounded-md border border-border bg-background px-2.5 py-1.5 font-mono text-xs",
                              )}
                              title={
                                typeof setting.value === "object"
                                  ? JSON.stringify(setting.value)
                                  : String(setting.value)
                              }
                            >
                              {typeof setting.value === "object"
                                ? JSON.stringify(setting.value)
                                : String(setting.value)}
                            </span>
                            {canUpdate && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-8 px-2"
                                onClick={() => beginEdit(setting)}
                                aria-label={`Edit ${settingLabel(setting.key)}`}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    <p className="mt-1.5 text-[11px] text-muted-foreground">
                      version {setting.version}
                      {setting.updated_at ? ` · changed ${formatRelative(setting.updated_at)}` : ""}
                      {setting.updated_by ? ` by ${setting.updated_by}` : ""}
                    </p>
                  </li>
                );
              })}
            </ul>
          </Panel>
        ))
      )}

      <div className="rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">Where these take effect</p>
        <ul className="mt-1.5 space-y-1">
          <li>
            <span className="font-mono">security.session_idle_timeout_minutes</span> sets the
            lifetime of newly issued access tokens. Tokens already in circulation keep their original
            expiry, so nobody is signed out mid-session by a change.
          </li>
          <li>
            <span className="font-mono">marketplace.bid_max_active_days</span> bounds how far ahead a
            trader may set a listing&apos;s expiry. A longer request is refused with an explanation.
          </li>
          <li>
            <span className="font-mono">verification.auto_approve</span> is off by default. Turning it
            on makes newly registered traders approved on creation, which is intended for
            demonstrations and test environments only.
          </li>
        </ul>
      </div>
    </>
  );
}
