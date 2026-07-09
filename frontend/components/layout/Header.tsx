'use client';
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { useNotifications } from "@/lib/NotificationContext";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useState, useEffect } from "react";
import { Menu, ChevronRight, TrendingUp, Leaf } from "lucide-react";
import { NotificationBell } from "@/components/notification/NotificationBell";
import { NotificationDropdown } from "@/components/notification/NotificationDropdown";

interface HeaderProps {
  locale: string;
  onMenuToggle: () => void;
}

export function Header({ locale, onMenuToggle }: HeaderProps) {
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const pathname = usePathname();
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <>
      <header
        className={`sticky top-0 z-30 h-16 flex items-center transition-all duration-300 ${
          scrolled
            ? "glass-strong shadow-sm"
            : "bg-background/80 backdrop-blur-xl"
        }`}
      >
        <div className="flex items-center justify-between w-full px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={onMenuToggle}
              className="lg:hidden w-9 h-9 flex items-center justify-center rounded-lg hover:bg-muted transition-colors text-muted-foreground"
              aria-label="Toggle menu"
            >
              <Menu size={20} />
            </button>

            <Link href={`/${locale}`} className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center shadow-sm">
                <Leaf size={16} className="text-primary-foreground" />
              </div>
              <span className="hidden sm:inline text-base font-bold tracking-tight text-foreground">
                I Spice
              </span>
            </Link>

            {pathname !== `/${locale}` && pathname !== "/" && (
              <div className="hidden md:flex items-center gap-2 text-sm">
                <ChevronRight size={12} className="text-muted-foreground" />
                <span className="text-muted-foreground font-medium capitalize">
                  {pathname.split("/").pop()?.replace(/-/g, " ") || ""}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-success" />
              </span>
              <TrendingUp size={14} className="text-primary" />
              <span className="text-xs font-semibold text-primary">Live Market</span>
            </div>

            {user && (
              <NotificationBell
                unreadCount={unreadCount}
                isOpen={dropdownOpen}
                onToggle={() => setDropdownOpen(!dropdownOpen)}
              />
            )}

            {user ? (
              <div className="flex items-center gap-3">
                <Badge variant="outline" className="hidden sm:flex items-center gap-1 text-xs">
                  <span className="text-amber-400">✦</span> {user.tokens_remaining}
                </Badge>
                <Link href={`/${locale}/profile`} className="relative">
                  <Avatar className="w-8 h-8">
                    <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                      {user.name?.charAt(0) || "U"}
                    </AvatarFallback>
                  </Avatar>
                </Link>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href={`/${locale}/login`}
                  className="hidden sm:inline-flex px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  href={`/${locale}/register`}
                  className="px-4 py-2 text-sm font-semibold bg-primary text-primary-foreground rounded-full hover:bg-primary/90 transition-all shadow-sm"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>
      {user && (
        <NotificationDropdown
          open={dropdownOpen}
          onClose={() => setDropdownOpen(false)}
          locale={locale}
        />
      )}
    </>
  );
}
