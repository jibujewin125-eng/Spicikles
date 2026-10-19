'use client';
import { AuthProvider, useAuth } from "@/lib/auth";
import { ReactNode } from "react";
import { NavigationTransitionProvider } from "@/components/navigation/NavigationTransitionProvider";
import { HelpWidget } from "@/components/HelpWidget";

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
      {/* The help widget is a first-class citizen of every page: state it is
          rendered inside the layout rather than a route, because a page only
          rendered the idle one never gets to file a ticket for itself. */}
      <HelpWidget />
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
