"use client";
import ErrorBoundary from "@/components/ui/errorboundary";
import { NotificationProvider } from "@/lib/NotificationContext";
import { Toaster } from "@/components/ui/sonner";
import { useEffect } from "react";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { useLocale } from "next-intl";
import React from "react";
import { useAuth } from "@/lib/auth";

function SessionExpiredListener() {
  const router = useNavigationRouter();
  const locale = useLocale();
  const { authStatus, expireSession } = useAuth();
  useEffect(() => {
    const h = () => {
      // Only a session that was actually live can expire. Without this guard an
      // anonymous visitor — or someone who has just signed out — gets yanked to
      // the login page from wherever they happened to be browsing.
      if (authStatus !== "authenticated") return;
      expireSession();
      router.push(`/${locale}/login`);
    };
    window.addEventListener("auth-expired", h);
    return () => window.removeEventListener("auth-expired", h);
  }, [router, locale, expireSession, authStatus]);
  return null;
}

export function ClientProviders({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary>
      <NotificationProvider>
        <SessionExpiredListener />
        {children}
        <Toaster />
      </NotificationProvider>
    </ErrorBoundary>
  );
}
