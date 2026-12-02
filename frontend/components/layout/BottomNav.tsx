'use client';
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Home, ShoppingBag, Plus, BarChart3, User, MapPin, ListOrdered, Calculator, MessageSquare } from "lucide-react";

interface BottomNavProps {
  locale: string;
}

export function BottomNav({ locale }: BottomNavProps) {
  const pathname = usePathname();
  const onMessaging = pathname.includes("/messages");
  const { user, loading } = useAuth();

  const isActive = (href: string) => {
    if (!href) return pathname === `/${locale}` || pathname === `/${locale}/dashboard`;
    return pathname === `/${locale}${href}` || pathname.startsWith(`/${locale}${href}/`);
  };

  const role = String(user?.role ?? "").trim().toLowerCase();
  const isTrader = role === "trader";
  const isFarmer = role === "farmer";

  const traderTabs = [
    { href: "/portal", icon: Home, label: "Home" },
    { href: "/marketplace", icon: ShoppingBag, label: "Market" },
    { href: "", icon: Plus, label: "New Bid", center: true },
    { href: "/messages/inbox", icon: MessageSquare, label: "Messages" },
    { href: "/profile", icon: User, label: "Profile" },
  ];

  const farmerTabs = [
    { href: "/dashboard", icon: Home, label: "Home" },
    { href: "/marketplace", icon: ShoppingBag, label: "Market" },
    { href: "", icon: Calculator, label: "Profit Analyser", center: true },
    { href: "/messages/inbox", icon: MessageSquare, label: "Messages" },
    { href: "/profile", icon: User, label: "Profile" },
  ];

  const tabs = isTrader ? traderTabs : isFarmer ? farmerTabs : null;
  const centerHref = isTrader ? "/bids" : "/calculator";

  if (loading || !tabs) {
    return (
      <nav className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-[env(safe-area-inset-bottom,0px)] ${onMessaging ? "messaging-dark " : ""}bg-background/95 backdrop-blur-xl border-t border-border shadow-[0_-4px_24px_-8px_rgba(0,0,0,0.12)]`}>
        <div className="h-[68px]" aria-hidden="true" />
      </nav>
    );
  }

  return (
    <nav className={`lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-[env(safe-area-inset-bottom,0px)] ${onMessaging ? "messaging-dark " : ""}bg-background/95 backdrop-blur-xl border-t border-border shadow-[0_-4px_24px_-8px_rgba(0,0,0,0.12)]`}>
      <div className="flex items-center justify-around h-[68px] px-1">
        {tabs.map((tab, i) => {
          const active = tab.center ? isActive(centerHref) : isActive(tab.href);
          const Icon = tab.icon;

          if (tab.center) {
            return (
              <Link
                key="center-tab"
                href={`/${locale}${centerHref}`}
                className="relative flex flex-col items-center justify-center -mt-6 group"
              >
                <div className="w-14 h-14 rounded-full flex items-center justify-center bg-primary text-primary-foreground shadow-sm transition-all duration-300 group-hover:bg-brand-700 active:scale-95">
                  <Icon size={26} strokeWidth={2.5} />
                </div>
                <span className="text-[10px] leading-tight mt-1 font-semibold text-primary">
                  {tab.label}
                </span>
              </Link>
            );
          }

          return (
            <Link
              key={tab.href + tab.label}
              href={`/${locale}${tab.href}`}
              className={`group flex flex-col items-center justify-center flex-1 h-full gap-1 transition-all duration-200 ${
                active
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <div className={`relative flex items-center justify-center w-8 h-8 rounded-full transition-all duration-300 ${
                active ? "bg-primary/10 scale-110" : "group-hover:bg-muted/50"
              }`}>
                <Icon size={active ? 22 : 20} strokeWidth={active ? 2.5 : 2} className="transition-all duration-300" />
                {active && (
                  <span className="absolute -bottom-1 w-1 h-1 rounded-full bg-primary" />
                )}
              </div>
              <span className={`text-[10px] leading-tight transition-all duration-300 ${active ? "font-bold" : "font-medium"}`}>
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
