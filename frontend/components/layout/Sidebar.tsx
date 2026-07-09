'use client';
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Home, ShoppingBag, BarChart3, Calendar, ListOrdered, ShieldCheck, Leaf, ArrowRight, LogOut, X, MapPin, Calculator, Briefcase } from "lucide-react";

interface SidebarProps {
  locale: string;
  open: boolean;
  onClose: () => void;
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
  { href: "/calculator", label: "Profit Calc", icon: <Calculator size={18} />, roles: ["farmer"] },
  { href: "/admin", label: "Admin", icon: <ShieldCheck size={18} />, roles: ["admin"] },
];

export function Sidebar({ locale, open, onClose }: SidebarProps) {
  const pathname = usePathname();
  const { user, logout } = useAuth();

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
    <>
      {open && <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden" onClick={onClose} />}
      <aside
        className={`fixed top-0 left-0 h-full w-64 z-50 bg-[var(--bg-canvas)] border-r border-[var(--border-color)] flex flex-col shadow-2xl transform transition-transform duration-300 ease-in-out ${
          open ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 lg:sticky lg:z-auto`}
      >
        <div className="flex items-center justify-between h-16 px-5 border-b border-[var(--border-color)] flex-shrink-0">
          <Link href={`/${locale}`} className="flex items-center gap-3" onClick={onClose}>
            <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-[var(--cardamom)] to-[var(--primary-hover)] flex items-center justify-center shadow-sm">
              <Leaf size={20} className="text-white" />
            </div>
            <div>
              <div className="text-base font-bold text-[var(--text-primary)] tracking-tight">I Spice</div>
              <div className="text-[10px] text-[var(--text-muted)] -mt-0.5 font-medium">Trading Platform</div>
            </div>
          </Link>
          <button
            onClick={onClose}
            className="lg:hidden w-11 h-11 flex items-center justify-center rounded-xl hover:bg-[var(--bg-hover)] transition-all duration-200 active:scale-90 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Close menu"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-0.5 scrollbar-hide">
          {filteredItems.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={`/${locale}${item.href}`}
                onClick={onClose}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  active
                    ? "bg-[var(--cardamom)]/20 text-[var(--cardamom-light)] border border-[var(--cardamom)]/30"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                }`}
              >
                <span className="flex-shrink-0 w-5 h-5 flex items-center justify-center">
                  {item.icon}
                </span>
                <span>{item.label}</span>
                {item.badge && (
                  <span className="ml-auto px-1.5 py-0.5 bg-red-500/20 text-red-400 text-xs font-bold rounded-md">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {user && (
          <div className="px-4 mb-3">
            <div className="p-4 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-color)]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-[var(--text-muted)] font-medium">Tokens</span>
                <span className="text-sm font-semibold text-[var(--turmeric-light)]">{user.tokens_remaining}</span>
              </div>
              <div className="w-full bg-[var(--border-color)] rounded-full h-1.5 mb-2 overflow-hidden">
                <div
                  className="bg-gradient-to-r from-[var(--turmeric)] to-[var(--turmeric-light)] h-1.5 rounded-full transition-all duration-500"
                  style={{ width: `${Math.min(100, ((user.tokens_remaining || 0) / 100) * 100)}%` }}
                />
              </div>
              <Link
                href={`/${locale}/pricing`}
                className="text-xs text-[var(--turmeric-light)] hover:text-[var(--turmeric)] flex items-center gap-1 transition-colors font-medium"
              >
                Upgrade <ArrowRight size={12} />
              </Link>
            </div>
          </div>
        )}

        <div className="p-3 border-t border-[var(--border-color)]">
          {user ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3 px-3 py-2.5 rounded-lg bg-[var(--bg-surface)]">
                <Avatar className="w-8 h-8">
                  <AvatarFallback className="bg-gradient-to-br from-[var(--cardamom)] to-[var(--primary-hover)] text-white text-xs font-bold">
                    {user.name?.charAt(0) || "U"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-[var(--text-primary)] truncate">{user.name || "User"}</div>
                  <div className="text-xs text-[var(--text-muted)] truncate">{user.email}</div>
                </div>
              </div>
              <button
                onClick={() => { logout(); onClose(); }}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <LogOut size={16} />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="space-y-2">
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
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
