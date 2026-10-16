"use client";

/**
 * Feature flags.
 *
 * A flag here is not a decoration: each one is read by a live code path, and the
 * page states which path. Turning one off changes what the platform does on the
 * next request, so disabling asks for a reason while enabling does not — an
 * operator switching a broken feature back on should not have to justify it.
 *
 * Flags default to enabled when the table cannot be read. That direction matters:
 * a database problem should leave the platform behaving as it did before flags
 * existed, not silently withdraw working features from users.
 */

import * as React from "react";
import { toast } from "sonner";
import { Info, RotateCcw, ShieldAlert } from "lucide-react";

import { adminApi, type FeatureFlag } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import { ReasonDialog } from "@/components/admin/dialogs";
import {
  AdminPageHeader,
  EmptyState,
  ErrorState,
  Panel,
  StatusPill,
  formatRelative,
} from "@/components/admin/primitives";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

/** What each flag actually governs, and what a user sees when it is off. */
const FLAG_EFFECTS: Record<string, { surface: string; whenOff: string }> = {
  farmer_profit_analyser: {
    surface:
      "Every endpoint under /profit — analysing a batch, the saved history, the trends, and reading a single past analysis.",
    whenOff:
      "Farmers opening the profit analyser see an error explaining the tool has been switched off. Because the history endpoints are gated too, previously saved analyses are unreachable while the flag is off — they are not deleted, and return when it is switched back on.",
  },
  trader_discovery_map: {
    surface: "GET /traders/nearby, which the farmer map reads to place verified traders.",
    whenOff:
      "The farmer map reports that trader discovery is unavailable rather than showing an empty map, so a farmer is not left thinking no traders are near them.",
  },
};

export default function AdminFeaturesPage() {
  const canUpdate = useHasPermission("features.update");

  const flags = useAdminResource((signal) => adminApi.listFeatures(), []);

  const [disableTarget, setDisableTarget] = React.useState<FeatureFlag | null>(null);
  const [busyKey, setBusyKey] = React.useState<string | null>(null);

  const setFlag = React.useCallback(
    async (flag: FeatureFlag, enabled: boolean, reason?: string) => {
      setBusyKey(flag.key);
      try {
        await adminApi.updateFeature(flag.key, { enabled, reason });
        toast.success(`${flag.name} ${enabled ? "enabled" : "disabled"}.`, {
          description: "Takes effect on the next request.",
        });
        flags.refetch();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not change the flag.");
      } finally {
        setBusyKey(null);
      }
    },
    [flags],
  );

  const enabledCount = (flags.data?.items ?? []).filter((flag) => flag.enabled).length;
  const total = flags.data?.items.length ?? 0;

  return (
    <>
      <AdminPageHeader
        title="Feature flags"
        description="Switches for whole features. Each one is enforced by the API, not by hiding a button."
        onRefresh={flags.refetch}
        refreshing={flags.refreshing}
      />

      <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <div className="space-y-1">
          <p>
            Flags are read by the API on each request, so switching one off affects the next call
            rather than the next deployment. They are not permissions: a flag withdraws a feature
            from everybody, while a permission decides who may use it.
          </p>
          <p>
            Only features with a real enforcement point appear here. A switch that nothing consults
            would be misleading, so one is not listed until the behaviour it controls exists.
          </p>
        </div>
      </div>

      {flags.error ? (
        <Panel>
          <ErrorState error={flags.error} onRetry={flags.refetch} />
        </Panel>
      ) : flags.loading ? (
        <Panel>
          <div className="space-y-3 p-4">
            {Array.from({ length: 2 }).map((_, index) => (
              <Skeleton key={index} className="h-28 w-full" />
            ))}
          </div>
        </Panel>
      ) : total === 0 ? (
        <Panel>
          <EmptyState
            title="No feature flags are defined"
            description="Flags are seeded with the database migration. A flag is only added once the behaviour it controls exists."
            icon={<ShieldAlert className="h-6 w-6" />}
          />
        </Panel>
      ) : (
        <>
          <Panel
            title="Switches"
            description={`${enabledCount} of ${total} enabled.`}
          >
            <ul className="divide-y divide-border">
              {flags.data!.items.map((flag) => {
                const effect = FLAG_EFFECTS[flag.key];
                const busy = busyKey === flag.key;

                return (
                  <li key={flag.key} className="px-4 py-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{flag.name}</span>
                          <StatusPill
                            status={flag.enabled ? "active" : "disabled"}
                            label={flag.enabled ? "Enabled" : "Disabled"}
                          />
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {flag.key}
                          </span>
                        </div>

                        <p className="text-xs text-muted-foreground">{flag.description}</p>

                        {effect && (
                          <dl className="space-y-1 rounded-lg border border-border bg-background px-3 py-2">
                            <div className="flex gap-2 text-xs">
                              <dt className="shrink-0 font-medium">Enforced at</dt>
                              <dd className="text-muted-foreground">{effect.surface}</dd>
                            </div>
                            <div className="flex gap-2 text-xs">
                              <dt className="shrink-0 font-medium">When off</dt>
                              <dd className="text-muted-foreground">{effect.whenOff}</dd>
                            </div>
                          </dl>
                        )}

                        <p className="text-[11px] text-muted-foreground">
                          {flag.updated_at
                            ? `Last changed ${formatRelative(flag.updated_at)}`
                            : "Never changed since it was created"}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <Switch
                          checked={flag.enabled}
                          disabled={!canUpdate || busy}
                          aria-label={`${flag.name}: ${flag.enabled ? "enabled" : "disabled"}`}
                          onCheckedChange={(next) => {
                            if (next) {
                              setFlag(flag, true);
                            } else {
                              setDisableTarget(flag);
                            }
                          }}
                        />
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>

          {!canUpdate && (
            <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
              <span>
                Your administrative role can read feature flags but not change them. Switching them
                requires the feature-flag permission.
              </span>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
            <RotateCcw className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              If the settings store cannot be reached, every flag is treated as enabled. The platform
              therefore keeps working during a database problem instead of quietly turning features
              off for users.
            </span>
          </div>
        </>
      )}

      <ReasonDialog
        open={disableTarget !== null}
        onOpenChange={(open) => !open && setDisableTarget(null)}
        title={`Disable ${disableTarget?.name ?? ""}?`}
        description="Users lose access to this feature on their next request."
        consequence={
          disableTarget ? (
            <>{FLAG_EFFECTS[disableTarget.key]?.whenOff ?? "The feature becomes unavailable."}</>
          ) : null
        }
        reasonLabel="Reason for disabling"
        reasonPlaceholder="What is wrong, so the next operator knows whether it is safe to re-enable."
        confirmLabel="Disable feature"
        onConfirm={async ({ reason }) => {
          if (disableTarget) await setFlag(disableTarget, false, reason);
        }}
      />
    </>
  );
}
