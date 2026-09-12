'use client';
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useNotifications } from "@/lib/NotificationContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Home, ShoppingBag, BarChart3, Calendar, ListOrdered, ShieldCheck, LogOut, X, MapPin, Calculator, Briefcase, MessageSquare, Settings, UserCheck } from "lucide-react";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from "@/components/ui/tooltip";

interface SidebarProps {
  locale: string;
  open: boolean;
  onClose: () => void;
  collapsed: boolean;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: number | string;
  roles?: string[];
}

const navItems: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: <Home size={18} />, roles: ["farmer"] },
  { href: "/portal", label: "Dashboard", icon: <Briefcase size={18} />, roles: ["trader"] },
  { href: "/marketplace", label: "Marketplace", icon: <ShoppingBag size={18} /> },
  { href: "/analytics", label: "Analytics", icon: <BarChart3 size={18} /> },
  { href: "/bids", label: "Bids", icon: <ListOrdered size={18} />, roles: ["trader"] },
  { href: "/calendar", label: "Calendar", icon: <Calendar size={18} />, roles: ["farmer"] },
  { href: "/map", label: "Trader Map", icon: <MapPin size={18} />, roles: ["farmer"] },
  { href: "/calculator", label: "Profit Analyser", icon: <Calculator size={18} />, roles: ["farmer"] },
  { href: "/messages/inbox", label: "Messages", icon: <MessageSquare size={18} />, roles: ["farmer", "trader"] },
  { href: "/settings", label: "Settings", icon: <Settings size={18} /> },
  { href: "/admin", label: "Admin", icon: <ShieldCheck size={18} />, roles: ["admin"] },
];

export function Sidebar({ locale, open, onClose, collapsed }: SidebarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const [completeness, setCompleteness] = useState<number | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    async function check() {
      let score = 0;
      let total = 0;
      total++; if (user!.name) score++;
      total++; if (user!.email) score++;
      try {
        const s = await api.get<any>("/settings/user");
        total++; if (s.preferred_unit && s.preferred_payment_method) score++;
      } catch { total++; }
      try {
        const sec = await api.get<any>("/auth/security-status");
        total++; if (sec.two_factor_enabled) score++;
      } catch { total++; }
      if (!cancelled) setCompleteness(Math.round((score / total) * 100));
    }
    check();
    return () => { cancelled = true; };
  }, [user]);

  const isActive = (href: string) => {
    if (href === "/") return pathname === `/${locale}` || pathname === `/${locale}/dashboard`;
    return pathname === `/${locale}${href}` || pathname.startsWith(`/${locale}${href}/`);
  };

  const filteredItems = navItems.filter((item) => {
    if (item.roles && user && !item.roles.includes(user.role)) return false;
    if (item.roles && !user) return false;
    return true;
  });

  return (
    <TooltipProvider delayDuration={0}>
      {/* Mobile backdrop */}
      {open && <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden" onClick={onClose} />}

      <aside
        className={`fixed top-0 left-0 h-full z-50 bg-[var(--bg-canvas)] border-r border-[var(--border-color)] flex flex-col shadow-2xl transform transition-all duration-300 ease-in-out ${
          open ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 lg:sticky lg:z-auto lg:h-screen ${
          collapsed ? "lg:w-[68px]" : "lg:w-64"
        } w-64`}
      >
        {/* Logo header */}
        <div className={`flex items-center h-16 border-b border-[var(--border-color)] flex-shrink-0 ${
          collapsed ? "justify-center px-2" : "justify-between px-5"
        }`}>
          <Link href={`/${locale}`} className="flex items-center gap-3 hover:opacity-90 transition-opacity" onClick={onClose}>
            {collapsed ? (
              <BrandLogo variant="symbol" size={28} />
            ) : (
              <BrandLogo variant="full" size={28} />
            )}
          </Link>
          {!collapsed && (
            <button
              onClick={onClose}
              className="lg:hidden w-11 h-11 flex items-center justify-center rounded-xl hover:bg-[var(--bg-hover)] transition-all duration-200 active:scale-90 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Navigation */}
        <nav className={`flex-1 overflow-y-auto py-3 scrollbar-hide ${collapsed ? "px-2 space-y-1" : "px-3 space-y-0.5"}`}>
          {filteredItems.map((item) => {
            const active = isActive(item.href);
            const iconEl = (
              <span className={`flex-shrink-0 flex items-center justify-center ${collapsed ? "w-10 h-10" : "w-5 h-5"}`}>
                {item.icon}
              </span>
            );

            const linkContent = (
              <Link
                key={item.href}
                href={`/${locale}${item.href}`}
                onClick={onClose}
                className={`flex items-center rounded-lg text-sm font-medium transition-all duration-200 ${
                  collapsed ? "justify-center p-0" : "gap-3 px-3 py-2.5"
                } ${
                  active
                    ? "bg-[var(--cardamom)]/20 text-[var(--cardamom-light)] border border-[var(--cardamom)]/30"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                {iconEl}
                {!collapsed && (
                  <>
                    <span className="flex-1">{item.label}</span>
                    {(item.badge || (item.href === "/messages/inbox" && unreadCount > 0)) && (
                      <span className="ml-auto px-1.5 py-0.5 bg-red-500/20 text-red-400 text-xs font-bold rounded-md">
                        {item.badge || unreadCount}
                      </span>
                    )}
                  </>
                )}
              </Link>
            );

            if (collapsed) {
              return (
                <Tooltip key={item.href}>
                  <TooltipTrigger asChild>
                    {linkContent}
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>
                    {item.label}
                  </TooltipContent>
                </Tooltip>
              );
            }

            return linkContent;
          })}
        </nav>

        {/* Profile completeness — only when expanded */}
        {!collapsed && user && completeness !== null && completeness < 100 && (
          <div className="px-4 mb-3">
            <Link
              href={`/${locale}/settings`}
              onClick={onClose}
              className="block p-3 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)] hover:border-[var(--cardamom)]/40 transition-colors group"
            >
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <UserCheck size={14} className="text-[var(--cardamom-light)]" />
                  <span className="text-xs font-medium text-[var(--text-primary)]">Complete profile</span>
                </div>
                <span className="text-xs font-bold text-[var(--cardamom-light)]">{completeness}%</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--bg-hover)]">
                <div
                  className="h-full rounded-full bg-[var(--cardamom)] transition-all duration-500"
                  style={{ width: `${completeness}%` }}
                />
              </div>
            </Link>
          </div>
        )}

        {/* User section */}
        <div className={`border-t border-[var(--border-color)] ${collapsed ? "p-2" : "p-3"}`}>
          {user ? (
            <div className={collapsed ? "space-y-1" : "space-y-2"}>
              {/* Avatar — always visible */}
              <div className={`flex items-center rounded-lg ${collapsed ? "justify-center p-2" : "gap-3 px-3 py-2.5 bg-[var(--bg-surface)]"}`}>
                <Avatar className="w-8 h-8">
                  {user.avatar_url && <AvatarImage src={user.avatar_url} alt={user.name || "User"} />}
                  <AvatarFallback className="bg-gradient-to-br from-[var(--cardamom)] to-[var(--primary-hover)] text-white text-xs font-bold">
                    {user.name?.charAt(0) || "U"}
                  </AvatarFallback>
                </Avatar>
                {!collapsed && (
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">{user.name || "User"}</div>
                    <div className="text-xs text-[var(--text-muted)] truncate">{user.email}</div>
                  </div>
                )}
              </div>

              {/* Sign out button */}
              {collapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      onClick={() => { logout(); onClose(); }}
                      className="w-full flex items-center justify-center p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--bg-hover)] transition-colors"
                    >
                      <LogOut size={16} />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>Sign Out</TooltipContent>
                </Tooltip>
              ) : (
                <button
                  onClick={() => { logout(); onClose(); }}
                  className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--bg-hover)] transition-colors"
                >
                  <LogOut size={16} />
                  Sign Out
                </button>
              )}
            </div>
          ) : (
            <div className={collapsed ? "space-y-1" : "space-y-2"}>
              {collapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Link
                      href={`/${locale}/login`}
                      onClick={onClose}
                      className="flex items-center justify-center p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-all"
                    >
                      <LogOut size={16} />
                    </Link>
                  </TooltipTrigger>
                  <TooltipContent side="right" sideOffset={8}>Sign In</TooltipContent>
                </Tooltip>
              ) : (
                <>
                  <Link
                    href={`/${locale}/login`}
                    onClick={onClose}
                    className="block w-full text-center py-2.5 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] rounded-lg hover:bg-[var(--bg-hover)] transition-all"
                  >
                    Sign In
                  </Link>
                  <Link
                    href={`/${locale}/register`}
                    onClick={onClose}
                    className="block w-full text-center py-2.5 text-sm font-semibold bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-all shadow-sm"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
}
