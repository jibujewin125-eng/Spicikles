'use client';
import { AuthProvider, useAuth } from "@/lib/auth";
import { ReactNode } from "react";
import { NavigationTransitionProvider } from "@/components/navigation/NavigationTransitionProvider";
import { HelpWidget } from "@/components/HelpWidget";
import { OnlineStatusGuard } from "@/components/layout/OnlineStatusGuard";
import { StatusScreen } from "@/components/ui/StatusScreen";

function LayoutContent({ children }: { children: ReactNode }) {
  const { loading } = useAuth();

  // The session check is asynchronous, so the FIRST render — the one the server
  // produced and the one React hydrates — cannot know whether a user exists.
  //
  // The page tree is therefore ALWAYS rendered, and the loading skeleton is
  // drawn ON TOP of it while the session is being resolved.
  //
  // It used to be the other way round: the skeleton REPLACED {children} until
  // the session resolved. Because this component sits in the ROOT layout, the
  // server rendered the skeleton INSTEAD of the page — the landing page then
  // existed only as serialized flight data and never as DOM — and the client
  // had to swap a server-rendered tree for a client-rendered one the moment
  // `loading` flipped. React treated that as a hydration mismatch and ran its
  // recovery path, which crashed the page:
  //   TypeError: Cannot read properties of null (reading 'removeChild')
  //   Error: Should not already be working.
  //
  // Rendering the tree unconditionally makes the server HTML and the first
  // client render identical, so there is nothing to recover from. The
  // skeleton still covers the viewport for the moment the session check
  // takes, so nothing of the page is revealed early.
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <main className="flex-1">
        {children}
      </main>
      {/* The help widget is a first-class citizen of every page: state it is
          rendered inside the layout rather than a route, because a page only
          rendered the idle one never gets to file a ticket for itself. */}
      <HelpWidget />
      <OnlineStatusGuard />
      {loading && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Checking your session"
          aria-busy="true"
          className="fixed inset-0 z-[1900] overflow-y-auto bg-background"
        >
          <StatusScreen
            kind="loading"
            title="Checking your session"
            description="This only takes a moment."
            progressLabel="Checking your session"
          />
        </div>
      )}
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
