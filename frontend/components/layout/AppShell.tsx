'use client';
import { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import { Footer } from "./Footer";
import { authRoutes, landingRoutes, stripLocale } from "@/lib/localePath";

const Sidebar = dynamic(() => import("./Sidebar").then(m => m.Sidebar), { ssr: false });
const Header = dynamic(() => import("./Header").then(m => m.Header), { ssr: false });
const BottomNav = dynamic(() => import("./BottomNav").then(m => m.BottomNav), { ssr: false });

interface AppShellProps {
  children: React.ReactNode;
}

function useLocaleFromPath(pathname: string): string {
  return "en";
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const locale = useLocaleFromPath(pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("sidebar-collapsed") === "true";
  });

  useEffect(() => {
    localStorage.setItem("sidebar-collapsed", String(sidebarCollapsed));
  }, [sidebarCollapsed]);

  const pathWithoutLocale = stripLocale(pathname);
  const isLanding = landingRoutes.includes(pathWithoutLocale);
  const isAuth = authRoutes.includes(pathWithoutLocale);
  const isMessages = pathWithoutLocale.startsWith("/messages");

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <div className="flex flex-1">
        {!isAuth && !isMessages && (
          <Sidebar
            locale={locale}
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            collapsed={sidebarCollapsed}
          />
        )}
        <div className={`flex-1 flex flex-col min-w-0 ${
          /* Messages (chat) locks to the dynamic viewport height so the thread
             recomputes when the on-screen keyboard opens; dvh degrades to the
             old behaviour in browsers without support. */
          isMessages ? "h-[100dvh] overflow-hidden" : ""
        }`}>
          {!isAuth && !isLanding && (
            <div className={isMessages ? "hidden" : "block"}>
              <Header
                locale={locale}
                onMenuToggle={() => setSidebarOpen(true)}
                sidebarCollapsed={sidebarCollapsed}
                onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
              />
            </div>
          )}
          <main className={isMessages ? "flex-1" : "flex-1 pb-20 lg:pb-0"}>
            {children}
          </main>
          {isLanding && <Footer />}
        </div>
      </div>
      {!isLanding && !isAuth && !isMessages && <BottomNav locale={locale} />}
    </div>
  );
}
