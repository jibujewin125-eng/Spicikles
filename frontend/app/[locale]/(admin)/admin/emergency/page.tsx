"use client";

/**
 * Emergency controls.
 *
 * These are the only controls in the console that affect people who are not
 * asking for them, so the page is deliberately blunt about consequences. Every
 * control states what it refuses, what it leaves alone, and who it does not
 * affect — because an operator engaging maintenance mode needs to know that
 * administrators can still sign in, or they may lock themselves out in a way
 * that looks far worse than it is.
 *
 * Controls can be given a time limit. That is the safety property worth
 * offering here: a control engaged at 02:00 and forgotten about should switch
 * itself off, and a control with no expiry is shown as indefinite rather than
 * appearing to have one.
 */

import * as React from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Ban,
  Clock,
  Lock,
  PlayCircle,
  RotateCcw,
  Siren,
  Store,
} from "lucide-react";

import { adminApi, type EmergencyControl } from "@/lib/admin";
import { useAdminResource } from "@/hooks/useAdminResource";
import { useHasPermission } from "@/components/admin/AdminGuard";
import { ReasonDialog } from "@/components/admin/dialogs";
import {
  AdminPageHeader,
  ErrorState,
  Panel,
  StatusPill,
  formatDateTime,
  formatRelative,
} from "@/components/admin/primitives";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

interface ControlPresentation {
  icon: React.ReactNode;
  /** What it refuses while engaged. */
  refuses: string;
  /** What it deliberately does not touch. */
  leavesAlone: string;
}

const PRESENTATION: Record<string, ControlPresentation> = {
  maintenance_mode: {
    icon: <Lock className="h-4 w-4" aria-hidden />,
    refuses:
      "Every request that is not part of administration, authentication, health, the public status endpoint or the public settings endpoint.",
    leavesAlone:
      "Administrators can still sign in and work. Reading a rate, fetching a price and the public status endpoint all keep working, so a visitor is told the platform is unavailable rather than shown a failed request.",
  },
  new_listings_paused: {
    icon: <Store className="h-4 w-4" aria-hidden />,
    refuses:
      "A trader creating, editing or reactivating a listing. Existing listings stay on the marketplace and farmers keep seeing them.",
    leavesAlone: "Bidding, reading, and everything administrative.",
  },
  bidding_paused: {
    icon: <Ban className="h-4 w-4" aria-hidden />,
    refuses: "A farmer expressing interest in a listing.",
    leavesAlone: "Existing expressions of interest, and all trader activity.",
  },
};

export default function AdminEmergencyPage() {
  const canOperate = useHasPermission("system.maintenance");

  const controls = useAdminResource((signal) => adminApi.listEmergency(), []);

  const [activateTarget, setActivateTarget] = React.useState<EmergencyControl | null>(null);
  const [clearTarget, setClearTarget] = React.useState<EmergencyControl | null>(null);
  const [expiryMinutes, setExpiryMinutes] = React.useState("");

  const submit = React.useCallback(
    async (control: EmergencyControl, active: boolean, reason: string) => {
      const minutes = expiryMinutes.trim() ? Number.parseInt(expiryMinutes, 10) : undefined;

      await adminApi.setEmergency(control.key, {
        active,
        reason,
        expires_in_minutes: active ? minutes : undefined,
      });

      toast.success(active ? `${control.label} engaged.` : `${control.label} cleared.`, {
        description:
          active && minutes
            ? `Switches itself off in ${minutes} minutes unless cleared sooner.`
            : undefined,
      });
      controls.refetch();
    },
    [expiryMinutes, controls],
  );

  const activeControls = (controls.data?.items ?? []).filter((control) => control.active);

  return (
    <>
      <AdminPageHeader
        title="Emergency controls"
        description="Immediate, reversible switches on platform activity. Each one requires a reason, which is recorded."
        onRefresh={controls.refetch}
        refreshing={controls.refreshing}
      />

      {activeControls.length > 0 ? (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-medium text-destructive">
            <Siren className="h-4 w-4" aria-hidden />
            {activeControls.length === 1
              ? "One emergency control is engaged."
              : `${activeControls.length} emergency controls are engaged.`}
          </div>
          <ul className="mt-2 space-y-1 text-xs text-foreground">
            {activeControls.map((control) => (
              <li key={control.key} className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{control.label}</span>
                {control.expires_at && (
                  <span className="text-muted-foreground">
                    — expires {formatRelative(control.expires_at)}
                  </span>
                )}
                {!control.expires_at && (
                  <span className="text-muted-foreground">— indefinite</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="flex items-center gap-2 rounded-lg border border-[var(--cardamom)]/30 bg-[var(--cardamom)]/10 px-4 py-3 text-xs">
          <PlayCircle className="h-4 w-4 text-[var(--cardamom)]" aria-hidden />
          <span>
            No emergency control is engaged. The platform is handling normal activity.
          </span>
        </div>
      )}

      <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--turmeric)]" aria-hidden />
        <div className="space-y-1">
          <p>
            Engaging a control takes effect for the next request, not on a schedule, and needs no
            restart. Clearing one does the same.
          </p>
          <p>
            Refusals are HTTP 503 with a reason, so an affected person is told the platform has
            paused that activity rather than seeing a broken page. Reads are never blocked by these
            controls.
          </p>
        </div>
      </div>

      {controls.error ? (
        <Panel>
          <ErrorState error={controls.error} onRetry={controls.refetch} />
        </Panel>
      ) : controls.loading ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {Array.from({ length: 3 }).map((_, index) => (
            <Skeleton key={index} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {(controls.data?.items ?? []).map((control) => {
            const presentation = PRESENTATION[control.key];
            return (
              <div
                key={control.key}
                className={cn(
                  "flex flex-col rounded-xl border p-4",
                  control.active
                    ? "border-destructive/40 bg-destructive/10"
                    : "border-border bg-card",
                )}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className={control.active ? "text-destructive" : "text-muted-foreground"}>
                    {presentation?.icon}
                  </span>
                  <span className="font-medium">{control.label}</span>
                  <StatusPill
                    status={control.active ? "emergency" : "inactive"}
                    label={control.active ? "Engaged" : "Not engaged"}
                  />
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {control.key}
                  </Badge>
                </div>

                <dl className="mt-3 space-y-2 text-xs">
                  {presentation && (
                    <>
                      <div className="flex gap-2">
                        <dt className="shrink-0 font-medium">Refuses</dt>
                        <dd className="text-muted-foreground">{presentation.refuses}</dd>
                      </div>
                      <div className="flex gap-2">
                        <dt className="shrink-0 font-medium">Leaves alone</dt>
                        <dd className="text-muted-foreground">{presentation.leavesAlone}</dd>
                      </div>
                    </>
                  )}
                </dl>

                {control.active && (
                  <div className="mt-3 space-y-1 rounded-lg border border-border bg-background px-3 py-2 text-xs">
                    {control.reason && (
                      <p>
                        <span className="font-medium">Reason: </span>
                        {control.reason}
                      </p>
                    )}
                    <p className="text-muted-foreground">
                      {control.activated_at
                        ? `Engaged ${formatDateTime(control.activated_at)}`
                        : "Engagement time not recorded"}
                    </p>
                    {control.expires_at && (
                      <p className="flex items-center gap-1 text-muted-foreground">
                        <Clock className="h-3 w-3" aria-hidden />
                        Expires {formatDateTime(control.expires_at)}
                      </p>
                    )}
                    {!control.expires_at && (
                      <p className="flex items-center gap-1 text-muted-foreground">
                        <AlertTriangle className="h-3 w-3" aria-hidden />
                        Indefinite — it will stay engaged until somebody clears it.
                      </p>
                    )}
                  </div>
                )}

                {canOperate && (
                  <div className="mt-4">
                    {control.active ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setClearTarget(control)}
                      >
                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                        Clear control
                      </Button>
                    ) : (
                      <Button size="sm" variant="destructive" onClick={() => setActivateTarget(control)}>
                        <Siren className="mr-1.5 h-3.5 w-3.5" />
                        Engage control
                      </Button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!canOperate && (
        <div className="flex items-start gap-2 rounded-lg border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>
            Your administrative role can read control state but not change it. Engaging a control
            requires the maintenance permission, which only a super administrator or administrator
            holds.
          </span>
        </div>
      )}

      {activateTarget && (
        <EngageDialog
          control={activateTarget}
          expiryMinutes={expiryMinutes}
          onExpiryMinutesChange={setExpiryMinutes}
          onOpenChange={(open) => !open && setActivateTarget(null)}
          onConfirm={async ({ reason }) => {
            await submit(activateTarget, true, reason);
          }}
        />
      )}

      <ReasonDialog
        open={clearTarget !== null}
        onOpenChange={(open) => !open && setClearTarget(null)}
        title={`Clear ${clearTarget?.label ?? ""}?`}
        description="Normal activity resumes immediately for everyone. No restart is needed."
        destructive={false}
        required={false}
        reasonLabel="Note (optional)"
        reasonPlaceholder="Why it was cleared, for the record."
        confirmLabel="Clear control"
        onConfirm={async ({ reason }) => {
          if (clearTarget) await submit(clearTarget, false, reason);
        }}
      />
    </>
  );
}

/**
 * Engaging a control: reason required, plus an optional self-reversal window.
 *
 * Separate from the shared reason dialog because the expiry field belongs here
 * and nowhere else in the console, and putting a control-specific field into a
 * generic dialog would make that dialog less usable everywhere else.
 */
function EngageDialog({
  control,
  expiryMinutes,
  onExpiryMinutesChange,
  onOpenChange,
  onConfirm,
}: {
  control: EmergencyControl;
  expiryMinutes: string;
  onExpiryMinutesChange: (value: string) => void;
  onOpenChange: (open: boolean) => void;
  onConfirm: (values: { reason: string }) => Promise<void>;
}) {
  const [reason, setReason] = React.useState("");
  const [pending, setPending] = React.useState(false);

  const trimmed = reason.trim();
  const minutes = expiryMinutes.trim() ? Number.parseInt(expiryMinutes, 10) : undefined;
  const minutesValid = minutes === undefined || (Number.isFinite(minutes) && minutes >= 5 && minutes <= 10080);

  const valid = trimmed.length >= 5 && minutesValid;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Engage ${control.label}`}
    >
      <div className="w-full max-w-lg rounded-xl border border-destructive/40 bg-card p-5">
        <div className="flex items-center gap-2">
          <Siren className="h-4 w-4 text-destructive" aria-hidden />
          <h2 className="text-base font-semibold">Engage {control.label}</h2>
        </div>

        <p className="mt-1 text-sm text-muted-foreground">{control.effect}</p>

        <div className="mt-4 space-y-1.5">
          <Label htmlFor="engage-reason">
            Reason<span className="ml-1 text-muted-foreground">(required)</span>
          </Label>
          <textarea
            id="engage-reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={3}
            autoFocus
            disabled={pending}
            placeholder="What is happening that requires this, and who decided?"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          />
          <p className="text-xs text-muted-foreground">
            Recorded in the audit trail against your account.
          </p>
        </div>

        <div className="mt-4 space-y-1.5">
          <Label htmlFor="engage-expiry">
            Switch itself off after (minutes)
            <span className="ml-1 text-muted-foreground">(optional)</span>
          </Label>
          <Input
            id="engage-expiry"
            type="number"
            min={5}
            max={10080}
            value={expiryMinutes}
            onChange={(event) => onExpiryMinutesChange(event.target.value)}
            placeholder="Leave empty for indefinite"
            disabled={pending}
          />
          <p className={cn("text-xs", minutesValid ? "text-muted-foreground" : "text-destructive")}>
            {minutesValid
              ? "Recommended for an overnight pause. A control with no expiry stays engaged until somebody clears it."
              : "Enter between 5 and 10080 minutes (one week), or leave it empty."}
          </p>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button
            size="sm"
            variant="destructive"
            disabled={!valid || pending}
            onClick={async () => {
              setPending(true);
              try {
                await onConfirm({ reason: trimmed });
                onOpenChange(false);
              } catch (error) {
                toast.error(
                  error instanceof Error ? error.message : "Could not engage the control.",
                );
              } finally {
                setPending(false);
              }
            }}
          >
            <Siren className="mr-1.5 h-3.5 w-3.5" />
            {pending ? "Engaging…" : "Engage control"}
          </Button>
        </div>
      </div>
    </div>
  );
}
