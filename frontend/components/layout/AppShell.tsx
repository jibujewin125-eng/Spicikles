'use client';
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "./Sidebar";
import { Header } from "./Header";
import { BottomNav } from "./BottomNav";
import { Footer } from "./Footer";

interface AppShellProps {
  children: React.ReactNode;
}

function useLocaleFromPath(pathname: string): string {
  return "en";
}

const landingRoutes = ["/", "/features", "/pricing", "/contact"];

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const locale = useLocaleFromPath(pathname);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const pathWithoutLocale = "/" + pathname.split("/").slice(2).join("/");
  const isLanding = landingRoutes.includes(pathWithoutLocale);
  const isMessages = pathWithoutLocale.startsWith("/messages");

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <div className="flex flex-1">
        <Sidebar locale={locale} open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
        <div className="flex-1 flex flex-col min-w-0">
          <div className={isMessages ? "hidden lg:block" : "block"}>
            <Header locale={locale} onMenuToggle={() => setSidebarOpen(true)} />
          </div>
          <main className="flex-1">
            {children}
          </main>
          {isLanding && <Footer />}
        </div>
      </div>
      {!isLanding && <BottomNav locale={locale} />}
    </div>
  );
}
