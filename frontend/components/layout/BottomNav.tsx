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
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-[env(safe-area-inset-bottom,0px)]">
      <div className="glass-strong rounded-t-[28px] mx-2 mb-2">
        <div className="flex items-center justify-around h-[68px] px-1 overflow-x-auto scrollbar-hide">
          {tabs.slice(0, 2).map((tab) => {
            const active = isActive(tab.href);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href + tab.label}
                href={`/${locale}${tab.href}`}
                className={`group flex flex-col items-center gap-1 py-2 px-3 min-w-[60px] rounded-xl transition-all duration-200 ${
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <div className={`relative flex items-center justify-center w-10 h-10 rounded-xl transition-all duration-200 ${
                  active ? "bg-primary/15" : "group-hover:bg-muted/30"
                }`}>
                  <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
                  {active && (
                    <span className="absolute -bottom-0.5 w-1 h-1 rounded-full bg-primary" />
                  )}
                </div>
                <span className={`text-[11px] leading-tight ${active ? "font-semibold" : "font-medium"}`}>{tab.label}</span>
              </Link>
            );
          })}

          <div className="relative flex items-center justify-center w-[64px] shrink-0">
            <Link
              href={`/${locale}${fabHref}`}
              className="group w-13 h-13 rounded-full flex items-center justify-center -translate-y-3 transition-all duration-200 active:scale-90 shadow-lg bg-primary text-primary-foreground shadow-primary/30 hover:shadow-xl hover:shadow-primary/40"
              aria-label={fabLabel}
            >
              <Plus size={24} strokeWidth={2.5} className="transition-transform duration-200 group-hover:rotate-90" />
            </Link>
          </div>

          {tabs.slice(2).map((tab) => {
            const active = isActive(tab.href);
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href + tab.label}
                href={`/${locale}${tab.href}`}
                className={`group flex flex-col items-center gap-1 py-2 px-3 min-w-[60px] rounded-xl transition-all duration-200 ${
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <div className={`relative flex items-center justify-center w-10 h-10 rounded-xl transition-all duration-200 ${
                  active ? "bg-primary/15" : "group-hover:bg-muted/30"
                }`}>
                  <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
                  {active && (
                    <span className="absolute -bottom-0.5 w-1 h-1 rounded-full bg-primary" />
                  )}
                </div>
                <span className={`text-[11px] leading-tight ${active ? "font-semibold" : "font-medium"}`}>{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
