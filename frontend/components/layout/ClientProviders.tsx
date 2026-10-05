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
  const { logout } = useAuth();
  useEffect(() => {
    const h = () => {
      document.cookie = "access_token=; path=/; max-age=0";
      document.cookie = "refresh_token=; path=/; max-age=0";
      router.push(`/${locale}/login`);
    };
    window.addEventListener("auth-expired", h);
    return () => window.removeEventListener("auth-expired", h);
  }, [router, locale, logout]);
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
