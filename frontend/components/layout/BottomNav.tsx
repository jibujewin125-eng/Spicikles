'use client';
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Home, ShoppingBag, Plus, BarChart3, User, MapPin, ListOrdered, Calendar, Calculator, MessageSquare } from "lucide-react";

interface BottomNavProps {
  locale: string;
}

export function BottomNav({ locale }: BottomNavProps) {
  const pathname = usePathname();
  const { user } = useAuth();

  const isActive = (href: string) => {
    if (!href) return pathname === `/${locale}` || pathname === `/${locale}/dashboard`;
    return pathname === `/${locale}${href}` || pathname.startsWith(`/${locale}${href}/`);
  };

  const isTrader = user?.role === "trader";

  const traderTabs = [
    { href: "/portal", icon: Home, label: "Home" },
    { href: "/marketplace", icon: ShoppingBag, label: "Market" },
    { href: "/messages/inbox", icon: MessageSquare, label: "Messages" },
    { href: "/bids", icon: ListOrdered, label: "Bids" },
    { href: "/analytics", icon: BarChart3, label: "Analytics" },
  ];

  const farmerTabs = [
    { href: "", icon: Home, label: "Home" },
    { href: "/marketplace", icon: ShoppingBag, label: "Market" },
    { href: "/messages/inbox", icon: MessageSquare, label: "Messages" },
    { href: "/calendar", icon: Calendar, label: "Calendar" },
    { href: "/map", icon: MapPin, label: "Map" },
  ];

  const tabs = isTrader ? traderTabs : farmerTabs;
  const fabHref = isTrader ? "/bids" : "/calculator";
  const fabLabel = isTrader ? "New Bid" : "Calculator";

  return (
    <>
      {/* Floating Action Button (FAB) positioned above the bottom nav on mobile */}
      <div className="lg:hidden fixed bottom-[84px] right-4 z-50">
        <Link
          href={`/${locale}${fabHref}`}
          className="group w-14 h-14 rounded-2xl flex items-center justify-center shadow-lg bg-primary text-primary-foreground shadow-primary/30 hover:shadow-xl hover:shadow-primary/40 hover:-translate-y-1 transition-all duration-300 active:scale-95"
          aria-label={fabLabel}
        >
          <Plus size={26} strokeWidth={2.5} className="transition-transform duration-300 group-hover:rotate-90" />
        </Link>
      </div>

      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-[env(safe-area-inset-bottom,0px)] bg-background/80 backdrop-blur-xl border-t border-border shadow-[0_-4px_24px_-8px_rgba(0,0,0,0.1)]">
        <div className="flex items-center justify-around h-[68px] px-2">
          {tabs.map((tab) => {
            const active = isActive(tab.href);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href + tab.label}
                href={`/${locale}${tab.href}`}
                className={`group flex flex-col items-center justify-center w-full h-full gap-1 pt-1 pb-1 transition-all duration-200 ${
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <div className={`relative flex items-center justify-center w-8 h-8 rounded-full transition-all duration-300 ${
                  active ? "bg-primary/10 scale-110" : "group-hover:bg-muted/50"
                }`}>
                  <Icon size={active ? 22 : 20} strokeWidth={active ? 2.5 : 2} className="transition-all duration-300" />
                </div>
                <span className={`text-[10px] leading-tight transition-all duration-300 ${active ? "font-bold scale-105" : "font-medium"}`}>
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
