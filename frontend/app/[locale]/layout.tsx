"use client";
import ErrorBoundary from "@/components/ui/errorboundary";
import { AppShell } from "@/components/layout/AppShell";
import { NotificationProvider } from "@/lib/NotificationContext";
import { Toaster } from "@/components/ui/sonner";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import React from "react";

function SessionExpiredListener() {
  const router = useRouter();
  const locale = useLocale();
  useEffect(() => {
    const h = () => {
      router.push(`/${locale}/login`);
    };
    window.addEventListener("auth-expired", h);
    return () => window.removeEventListener("auth-expired", h);
  }, [router, locale]);
  return null;
}

export default function LocaleLayout({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary>
      <NotificationProvider>
        {/* TOKEN_SYSTEM_REMOVED — UpgradeListener (upgrade-required event) removed */}
        <SessionExpiredListener />
        <AppShell>
          {children}
        </AppShell>
        <Toaster />
      </NotificationProvider>
    </ErrorBoundary>
  );
}
