"use client";

/**
 * Staff and administrative roles.
 *
 * A role here is a fixed bundle of permissions, listed in full before it is
 * granted so the grantor can see exactly what they are handing over. Permissions
 * are re-derived from the database on every request, so a change takes effect on
 * the holder's next call rather than whenever their token happens to expire.
 *
 * The console refuses to remove the last usable super administrator, and the
 * backend refuses independently — both, because losing that account would leave
 * the platform with no way to manage anything.
 */

import * as React from "react";
import { toast } from "sonner";
import { Check, KeyRound, ShieldCheck, UserPlus, UserX } from "lucide-react";

import { adminApi, type AdminRole, type StaffMember } from "@/lib/admin";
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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export default function AdminStaffPage() {
  const canManage = useHasPermission("admins.manage");

  const staff = useAdminResource((signal) => adminApi.listStaff(), []);
  const roles = useAdminResource((signal) => adminApi.listStaffRoles(), []);

  const [grantOpen, setGrantOpen] = React.useState(false);
  const [grantTarget, setGrantTarget] = React.useState<{ id: string; email: string } | null>(null);
  const [grantRole, setGrantRole] = React.useState<AdminRole>("support_officer");
  const [grantNote, setGrantNote] = React.useState("");
  const [granting, setGranting] = React.useState(false);

  const [revokeTarget, setRevokeTarget] = React.useState<StaffMember | null>(null);
  const [roleToChange, setRoleToChange] = React.useState<StaffMember | null>(null);
  const [pendingRole, setPendingRole] = React.useState<AdminRole>("support_officer");

  const [candidateSearch, setCandidateSearch] = React.useState("");
  const candidates = useAdminResource(
    (signal) => adminApi.listStaffCandidates(candidateSearch),
    [candidateSearch],
    { enabled: grantOpen },
  );

  const currentUserId = staff.data?.current_user_id;
  const usableSuperAdmins = staff.data?.usable_super_admins ?? 0;

  const handleGrant = React.useCallback(async () => {
    if (!grantTarget) return;
    setGranting(true);
    try {
      await adminApi.grantRole(grantTarget.id, {
        admin_role: grantRole,
        note: grantNote.trim() || undefined,
      });
      toast.success(`${grantTarget.email} granted ${grantRole.replace(/_/g, " ")}.`, {
        description: "Takes effect on their next request.",
      });
      setGrantOpen(false);
      setGrantTarget(null);
      setGrantNote("");
      staff.refetch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not grant the role.");
    } finally {
      setGranting(false);
    }
  }, [grantTarget, grantRole, grantNote, staff]);

  const handleChangeRole = React.useCallback(async () => {
    if (!roleToChange) return;
    await adminApi.grantRole(roleToChange.user_id, { admin_role: pendingRole });
    toast.success("Role changed.", { description: "Takes effect on their next request." });
    staff.refetch();
  }, [roleToChange, pendingRole, staff]);

  const handleRevoke = React.useCallback(
    async ({ reason }: { reason: string }) => {
      if (!revokeTarget) return;
      await adminApi.revokeRole(revokeTarget.user_id, { reason });
      toast.success(`Administrative access withdrawn from ${revokeTarget.email}.`);
      staff.refetch();
    },
    [revokeTarget, staff],
  );

  const selectedRole = roles.data?.roles.find((role) => role.value === grantRole);
  const changeRoleDetail = roles.data?.roles.find((role) => role.value === pendingRole);

  return (
    <>
      <AdminPageHeader
        title="Staff and roles"
        description="Who holds administrative access, and exactly what each role permits."
        onRefresh={() => {
          staff.refetch();
          roles.refetch();
        }}
        refreshing={staff.refreshing}
        actions={
          canManage ? (
            <Button size="sm" onClick={() => setGrantOpen(true)}>
              <UserPlus className="mr-1.5 h-3.5 w-3.5" />
              Grant access
            </Button>
          ) : undefined
        }
      />

      {usableSuperAdmins <= 1 && (
        <div className="flex items-start gap-2 rounded-lg border border-[var(--turmeric)]/40 bg-[var(--turmeric)]/10 px-4 py-3 text-xs">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--turmeric)]" aria-hidden />
          <div>
            <p className="font-medium">
              {usableSuperAdmins === 0
                ? "No usable super administrator exists."
                : "Only one usable super administrator exists."}
            </p>
            <p className="mt-0.5 text-muted-foreground">
              The last usable super administrator cannot be suspended, deactivated or have their
              role withdrawn, because that would leave nobody able to restore access. Grant a second
              one before making changes to this account.
            </p>
          </div>
        </div>
      )}

      <Panel
        title="Administrators"
        description="Every account currently holding an administrative role."
      >
        {staff.error ? (
          <ErrorState error={staff.error} onRetry={staff.refetch} />
        ) : staff.loading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-14 w-full" />
            ))}
          </div>
        ) : (staff.data?.items.length ?? 0) === 0 ? (
          <EmptyState
            title="No administrative roles are granted"
            description="Run the provisioning script to create the first super administrator."
            icon={<KeyRound className="h-6 w-6" />}
          />
        ) : (
          <ul className="divide-y divide-border">
            {staff.data!.items.map((member) => {
              const isSelf = member.user_id === currentUserId;
              const isLastSuper =
                member.admin_role === "super_admin" && usableSuperAdmins <= 1;
              const locked = isSelf || isLastSuper;

              return (
                <li key={member.user_id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium">{member.name || member.email}</span>
                      <StatusPill status="info" label={member.admin_role_label ?? "no role"} />
                      {isSelf && <Badge variant="secondary" className="text-[10px]">You</Badge>}
                      {member.suspended && <StatusPill status="suspended" />}
                      {!member.is_active && <StatusPill status="deactivated" />}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">{member.email}</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {member.permissions.length} permission
                      {member.permissions.length === 1 ? "" : "s"}
                      {member.granted_at ? ` · granted ${formatRelative(member.granted_at)}` : ""}
                      {member.note ? ` · ${member.note}` : ""}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button variant="outline" size="sm" className="h-7 text-xs">
                          Permissions ({member.permissions.length})
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent align="end" className="w-72 sm:w-80">
                        <p className="text-xs font-medium">
                          {member.admin_role_label ?? "No role"} permits
                        </p>
                        <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto">
                          {member.permissions.map((permission) => (
                            <li key={permission} className="flex items-center gap-2 text-xs">
                              <Check className="h-3 w-3 shrink-0 text-[var(--cardamom)]" aria-hidden />
                              <span className="font-mono">{permission}</span>
                            </li>
                          ))}
                        </ul>
                      </PopoverContent>
                    </Popover>

                    {canManage && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={isLastSuper}
                          title={
                            isLastSuper
                              ? "The last usable super administrator's role cannot be changed."
                              : undefined
                          }
                          onClick={() => {
                            setRoleToChange(member);
                            setPendingRole(member.admin_role ?? "support_officer");
                          }}
                        >
                          Change role
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-xs text-destructive hover:text-destructive"
                          disabled={locked}
                          title={
                            isSelf
                              ? "You cannot withdraw your own access."
                              : isLastSuper
                                ? "The last usable super administrator cannot be withdrawn."
                                : undefined
                          }
                          onClick={() => setRevokeTarget(member)}
                        >
                          <UserX className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <Panel
        title="Roles"
        description="Roles are fixed bundles. Every permission each one carries is listed."
      >
        {roles.error ? (
          <ErrorState error={roles.error} onRetry={roles.refetch} />
        ) : roles.loading ? (
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-32 w-full" />
            ))}
          </div>
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            {roles.data?.roles.map((role) => (
              <div key={role.value} className="rounded-lg border border-border bg-background p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{role.label}</span>
                  <Badge variant="secondary" className="text-[10px] tabular-nums">
                    {role.permission_count}
                  </Badge>
                </div>
                <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{role.value}</p>
                <ul className="mt-2 max-h-40 space-y-0.5 overflow-y-auto">
                  {role.permissions.map((permission) => (
                    <li key={permission} className="font-mono text-[11px] text-muted-foreground">
                      {permission}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </Panel>

      {/* Grant access */}
      {grantOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Grant administrative access"
        >
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-xl border border-border bg-card">
            <div className="border-b border-border px-5 py-3">
              <h2 className="text-base font-semibold">Grant administrative access</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Only accounts already registered as administrators can hold an administrative role.
              </p>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              <div className="space-y-1.5">
                <Label htmlFor="candidate">Account</Label>
                <Input
                  id="candidate"
                  value={candidateSearch}
                  onChange={(event) => setCandidateSearch(event.target.value)}
                  placeholder="Search by email or name…"
                />
                <div className="max-h-40 overflow-y-auto rounded-lg border border-border">
                  {candidates.loading ? (
                    <div className="p-2">
                      <Skeleton className="h-8 w-full" />
                    </div>
                  ) : (candidates.data?.items.length ?? 0) === 0 ? (
                    <p className="px-3 py-3 text-xs text-muted-foreground">
                      {candidateSearch
                        ? "No administrator account matches that search."
                        : "No eligible accounts. Only accounts of type “admin” can be granted a role."}
                    </p>
                  ) : (
                    candidates.data!.items.map((candidate) => (
                      <button
                        key={candidate.id}
                        type="button"
                        onClick={() => setGrantTarget({ id: candidate.id, email: candidate.email })}
                        className={cn(
                          "block w-full px-3 py-2 text-left text-sm transition-colors",
                          grantTarget?.id === candidate.id ? "bg-[var(--cardamom)]/15" : "hover:bg-muted/50",
                        )}
                      >
                        <span className="block truncate">{candidate.name || candidate.email}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {candidate.email}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="role">Role</Label>
                <Select value={grantRole} onValueChange={(value) => setGrantRole(value as AdminRole)}>
                  <SelectTrigger id="role">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {roles.data?.roles.map((role) => (
                      <SelectItem key={role.value} value={role.value}>
                        {role.label} ({role.permission_count})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedRole && (
                  <div className="rounded-lg border border-border bg-background p-2.5">
                    <p className="text-[11px] font-medium text-muted-foreground">
                      This role will permit:
                    </p>
                    <ul className="mt-1 space-y-0.5">
                      {selectedRole.permissions.map((permission) => (
                        <li key={permission} className="font-mono text-[11px]">
                          {permission}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="grant-note">
                  Note<span className="ml-1 text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="grant-note"
                  value={grantNote}
                  onChange={(event) => setGrantNote(event.target.value)}
                  placeholder="Why this access is being granted."
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-border px-5 py-3">
              <Button variant="outline" size="sm" onClick={() => setGrantOpen(false)} disabled={granting}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleGrant} disabled={!grantTarget || granting}>
                {granting ? "Granting…" : "Grant access"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Change role */}
      {roleToChange && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Change role"
        >
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-5">
            <h2 className="text-base font-semibold">Change role for {roleToChange.email}?</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Currently {roleToChange.admin_role_label ?? "no role"}. The change applies on their
              next request.
            </p>
            <div className="mt-4 space-y-1.5">
              <Label htmlFor="new-role">New role</Label>
              <Select value={pendingRole} onValueChange={(value) => setPendingRole(value as AdminRole)}>
                <SelectTrigger id="new-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {roles.data?.roles.map((role) => (
                    <SelectItem key={role.value} value={role.value}>
                      {role.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {changeRoleDetail && (
              <p className="mt-2 text-xs text-muted-foreground">
                That role carries {changeRoleDetail.permission_count} permissions.
              </p>
            )}
            <div className="mt-5 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setRoleToChange(null)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleChangeRole}>
                Change role
              </Button>
            </div>
          </div>
        </div>
      )}

      <ReasonDialog
        open={revokeTarget !== null}
        onOpenChange={(open) => !open && setRevokeTarget(null)}
        title={`Withdraw administrative access from ${revokeTarget?.email ?? ""}?`}
        description="The account keeps its platform role but loses every administrative permission, on its next request."
        consequence={
          <>
            They will be refused at every console endpoint immediately. Farming or trading access is
            unaffected.
          </>
        }
        reasonLabel="Reason for withdrawal"
        confirmLabel="Withdraw access"
        onConfirm={handleRevoke}
      />
    </>
  );
}
