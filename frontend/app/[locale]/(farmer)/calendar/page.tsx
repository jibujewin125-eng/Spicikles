"use client";
import { useEffect } from "react";
import { lazy, Suspense } from "react";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";

const TransactionCalendar = lazy(() => import("@/components/calendar/TransactionCalendar"));

export default function CalendarPage() {
  const { user, loading } = useAuth();
  const router = useNavigationRouter();

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "farmer") {
      router.replace("/");
    }
  }, [user, loading, router]);

  if (loading || !user || user.role !== "farmer") return null;
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Calendar</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">Transaction Calendar</h1>
          <p className="text-muted-foreground mt-1 text-sm">Log sales, visualize revenue trends, and track your best-performing spices over time</p>
        </div>
        <button className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground text-sm font-bold rounded-xl hover:bg-brand-700 transition-colors shrink-0">
          <Plus className="w-4 h-4" /> Add Sale
        </button>
      </div>

      {/* TODO: Replace with real calendar stats from /api/calendar/dashboard */}
      <div className="grid sm:grid-cols-3 gap-3 mb-6">
        {[
          { label: "Total Revenue" },
          { label: "Top Commodity" },
          { label: "YTD Revenue" },
        ].map((s, i) => (
          <div key={i} className="bg-card border border-border rounded-xl p-5">
            <div className="text-xs text-muted-foreground font-bold mb-1">{s.label}</div>
            <Skeleton className="h-7 w-24 mt-1" />
            <Skeleton className="h-4 max-w-full mt-2" />
          </div>
        ))}
      </div>

      {/* Match the loaded layout (1:2 cards) so the swap to content is silent. */}
      <Suspense fallback={
        <div className="grid lg:grid-cols-3 gap-5">
          <div className="rounded-xl bg-card border border-border p-6 space-y-3">
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-11 w-full" />
          </div>
          <div className="lg:col-span-2 rounded-xl bg-card border border-border p-6 space-y-3">
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="h-5 w-16 rounded-full" />
            </div>
            {[1, 2, 3].map(i => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        </div>
      }>
        <TransactionCalendar />
      </Suspense>
    </div>
  );
}
