'use client';
import { AuthProvider, useAuth } from "@/lib/auth";
import { ReactNode } from "react";
import { NavigationTransitionProvider } from "@/components/navigation/NavigationTransitionProvider";

function LayoutContent({ children }: { children: ReactNode }) {
  const { loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-primary animate-pulse" />
          <div className="w-24 h-3 rounded bg-muted animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <main className="flex-1">
        {children}
      </main>
    </div>
  );
}

export function ClientLayout({ children }: { children: ReactNode }) {
  return (
    <NavigationTransitionProvider>
      <AuthProvider>
        <LayoutContent>{children}</LayoutContent>
      </AuthProvider>
    </NavigationTransitionProvider>
  );
}
