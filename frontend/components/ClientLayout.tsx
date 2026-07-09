'use client';
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { AuthProvider, useAuth } from "@/lib/auth";
import { Home, ShoppingBag, Map as MapIcon, Calendar, Calculator, BarChart3, Briefcase, ListOrdered, Settings, CreditCard, HelpCircle, Sprout, Leaf } from "lucide-react";
import { useState, ReactNode } from "react";
import UpgradeModal from "@/components/paywall/UpgradeModal";

function LayoutContent({ children }: { children: ReactNode }) {
  const { role, tokens, loading } = useAuth();
  const pathname = usePathname();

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
    </div>
  );
}

export function ClientLayout({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <LayoutContent>{children}</LayoutContent>
    </AuthProvider>
  );
}
