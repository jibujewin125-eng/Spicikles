"use client";

/**
 * Console access guard and permission gate.
 *
 * Two distinct jobs, kept separate on purpose:
 *
 * 1. `AdminGuard` decides whether the console may render at all. It requires a
 *    signed-in account of type `admin` **and** an administrative assignment.
 *    An admin-type account with no assignment has no capability whatsoever, so
 *    it is turned away rather than shown an empty console.
 *
 * 2. `RequirePermission` hides a control the operator cannot use. This is
 *    presentation only. Hiding a button is not authorisation: every one of these
 *    actions is re-checked by the backend on the request itself, and a client
 *    that ignored this component entirely would still be refused.
 */

import { useEffect, type ReactNode } from "react";
import { ShieldAlert, Loader2 } from "lucide-react";

import { useAuth } from "@/lib/auth";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { Button } from "@/components/ui/button";

export function AdminGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const router = useNavigationRouter();

  const isAdminAccount = user?.role === "admin";
  const hasAssignment = Boolean(user?.admin_role);
  const allowed = Boolean(user) && isAdminAccount && hasAssignment;

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
      return;
    }
    if (!allowed) {
      router.replace("/");
    }
  }, [user, loading, allowed, router]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Checking access…
        </div>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
        <ShieldAlert className="h-8 w-8 text-[var(--turmeric)]" />
        <h1 className="text-lg font-semibold">Administrative access required</h1>
        <p className="text-sm text-muted-foreground">
          {isAdminAccount && !hasAssignment
            ? "This account has the administrator account type but no administrative role has been granted to it."
            : "This area is limited to accounts holding an administrative role."}
        </p>
        <Button variant="outline" size="sm" onClick={() => router.replace("/")}>
          Return to the platform
        </Button>
      </div>
    );
  }

  return <>{children}</>;
}

/** Does the current account hold `permission`? Presentation gating only. */
export function useHasPermission(permission: string): boolean {
  const { user } = useAuth();
  const permissions = user?.admin_permissions;
  return Array.isArray(permissions) && permissions.includes(permission);
}

export function useAdminRole(): string | null {
  const { user } = useAuth();
  return user?.admin_role ?? null;
}

/**
 * Render children only when the operator holds the permission.
 *
 * `fallback` is what to show instead — by default nothing, because an
 * unavailable action is usually better absent than greyed out.
 */
export function RequirePermission({
  permission,
  children,
  fallback = null,
}: {
  permission: string | string[];
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { user } = useAuth();
  const permissions = user?.admin_permissions ?? [];
  const required = Array.isArray(permission) ? permission : [permission];
  const allowed = required.every((p) => permissions.includes(p));
  return <>{allowed ? children : fallback}</>;
}
