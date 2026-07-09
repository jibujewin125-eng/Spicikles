"use client";
import { lazy, Suspense } from "react";
import ErrorBoundary from "@/components/ui/errorboundary";
import { AppShell } from "@/components/layout/AppShell";
import { NotificationProvider } from "@/lib/NotificationContext";
import { Toaster } from "@/components/ui/sonner";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "next-intl";
import React from "react";

const UpgradeModal = lazy(() => import("@/components/paywall/UpgradeModal"));

function UpgradeListener() {
  const [feature, setFeature] = useState<string | null>(null);
  useEffect(() => {
    const h = (e: Event) => setFeature((e as CustomEvent).detail?.feature || "unknown");
    window.addEventListener("upgrade-required", h);
    return () => window.removeEventListener("upgrade-required", h);
  }, []);
  return feature ? (
    <Suspense fallback={null}>
      <UpgradeModal feature={feature} onClose={() => setFeature(null)} />
    </Suspense>
  ) : null;
}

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
        <UpgradeListener />
        <SessionExpiredListener />
        <AppShell>
          {children}
        </AppShell>
        <Toaster />
      </NotificationProvider>
    </ErrorBoundary>
  );
}
