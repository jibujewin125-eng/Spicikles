"use client";
import { useEffect } from "react";
import { lazy, Suspense } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Plus } from "lucide-react";

const TransactionCalendar = lazy(() => import("@/components/calendar/TransactionCalendar"));

export default function CalendarPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "farmer") {
      router.replace("/");
    }
  }, [user, loading, router]);

  if (loading || !user || user.role !== "farmer") return null;
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary live-pulse" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Calendar</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight" style={{ fontFamily: "var(--font-display)" }}>Transaction Calendar</h1>
          <p className="text-muted-foreground mt-1 text-sm">Log sales, visualize revenue trends, and track your best-performing spices over time</p>
        </div>
        <button className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground text-sm font-bold rounded-xl transition-all shadow-lg shadow-primary/30 hover:shadow-xl">
          <Plus className="w-4 h-4" /> Add Sale
        </button>
      </div>

      {/* TODO: Replace with real calendar stats from /api/calendar/dashboard */}
      <div className="grid sm:grid-cols-3 gap-4 mb-6">
        {[
          { label: "Total Revenue" },
          { label: "Top Commodity" },
          { label: "YTD Revenue" },
        ].map((s, i) => (
          <div key={i} className="bg-card border border-border rounded-xl shadow-sm p-5">
            <div className="text-xs text-muted-foreground font-bold mb-1">{s.label}</div>
            <Skeleton className="h-7 w-24 mt-1" />
            <Skeleton className="h-4 w-16 mt-2" />
          </div>
        ))}
      </div>

      <Suspense fallback={<div className="h-[500px] rounded-xl bg-card border border-border p-6"><div className="w-full h-[400px] bg-muted/30 animate-pulse rounded-lg" /></div>}>
        <TransactionCalendar />
      </Suspense>
    </div>
  );
}
