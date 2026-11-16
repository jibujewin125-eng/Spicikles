"use client";

import { LogIn } from "lucide-react";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { useAuth } from "@/lib/auth";

/**
 * The welcome screen's way in.
 *
 * The sign-in affordance lives in the header and in the sidebar, but
 * neither is a short walk: the header's link is hidden on a phone, and
 * on both the drawer has to be opened and scrolled to the bottom before
 * anyone finds it. A visitor who lands here to look at the prices has
 * to be able to sign in from where they are standing.
 *
 * The button leads to the application's own login page - credentials,
 * Google sign-in, two-factor and account recovery all live there and
 * are not duplicated here. It is shown only to signed-out visitors, the
 * same rule the header and the sidebar follow.
 */
export function SignInAction({ locale }: { locale: string }) {
  const { authStatus } = useAuth();

  if (authStatus !== "unauthenticated") return null;

  return (
    <Link href={`/${locale}/login`} className="btn-secondary">
      <LogIn className="w-5 h-5" /> Sign In
    </Link>
  );
}
