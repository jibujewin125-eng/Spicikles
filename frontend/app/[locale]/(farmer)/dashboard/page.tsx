"use client";
import { useAuth } from "@/lib/auth";
import { sanitize } from "@/lib/sanitize";
import { useGeolocation } from "@/lib/useGeolocation";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/emptystate";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { TransitionLink as Link } from "@/components/navigation/TransitionLink";
import { useLocale } from "next-intl";
import { useEffect, useState, lazy, Suspense, useCallback } from "react";
import { useNavigationRouter } from "@/components/navigation/useNavigationRouter";
import { NEARBY_TRADER_RADIUS_KM } from "@/lib/nearby";
import { TrendingUp, TrendingDown, Leaf, ArrowRight, Calculator, Clock, Sprout, MessageSquare } from "lucide-react";
import { PriceInsightModal } from "@/components/rates/PriceInsightModal";

const SpiceRateChart = lazy(() => import("@/components/rates/SpiceRateChart"));

const COMMODITY_LABELS: Record<string, string> = {
  cardamom: "Cardamom",
  black_pepper: "Black Pepper",
  nutmeg: "Nutmeg",
  turmeric: "Turmeric",
};

interface ActivityItem {
  icon: typeof Sprout;
  title: string;
  subtitle: string;
  timeLabel: string;
  status: string;
  statusColor: string;
}

function logPollFailure(scope: string, err: unknown) {
  if (err instanceof TypeError) {
    console.debug(`[DashboardPage] ${scope} skipped (backend unreachable):`, err);
  } else {
    console.error(`[DashboardPage] Failed ${scope}:`, err);
  }
}

export default function DashboardPage() {
  const { user, loading } = useAuth();
  const router = useNavigationRouter();
  const locale = useLocale();
  const geo = useGeolocation();
  const [rates, setRates] = useState<Record<string, any>>({});
  const [changes, setChanges] = useState<Record<string, number>>({});
  const [traders, setTraders] = useState<any[]>([]);
  const [tradersLoading, setTradersLoading] = useState(true);
  // TODO: Replace with real activity data from /api/activity (auth required)
  const [activities] = useState<ActivityItem[]>([]);
  const [insightCommodity, setInsightCommodity] = useState<string | null>(null);

  const fetchRates = useCallback(async () => {
    try {
      const res = await fetch("/api/rates/live", { credentials: "include" });
      const data = await res.json();
      const mapped: Record<string, any> = {};
      (data.rates || []).forEach((r: any) => { mapped[r.commodity] = r; });
      setRates(mapped);
    } catch (err) { logPollFailure("the live rates poll", err); }
  }, []);

  const fetchChanges = useCallback(async () => {
    try {
      const res = await fetch("/api/rates/chart", { credentials: "include" });
      const data = await res.json();
      const series: Record<string, { date: string; price_per_kg: number }[]> = data.series || {};
      const computed: Record<string, number> = {};
      for (const [commodity, points] of Object.entries(series)) {
        if (points.length >= 2) {
          const sorted = points.sort(
            (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
          );
          const latest = sorted[sorted.length - 1].price_per_kg;
          const previous = sorted[sorted.length - 2].price_per_kg;
          computed[commodity] = ((latest - previous) / previous) * 100;
        } else {
          computed[commodity] = 0;
        }
      }
      setChanges(computed);
    } catch (err) { logPollFailure("the rate changes poll", err); }
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "farmer") {
      router.replace("/");
      return;
    }
    fetchRates();
    fetchChanges();
    const interval = setInterval(() => {
      fetchRates();
    }, 60000);
    return () => clearInterval(interval);
  }, [loading, user, router, fetchRates, fetchChanges]);

  useEffect(() => {
    const params = new URLSearchParams({ lat: geo.lat, lng: geo.lng, radius: String(NEARBY_TRADER_RADIUS_KM) });
    fetch(`/api/traders/nearby?${params}`, {
      credentials: "include",
    })
      .then(r => r.json())
      .then(d => setTraders(Array.isArray(d) ? d : []))
      .catch((err) => logPollFailure("loading nearby traders", err))
      .finally(() => setTradersLoading(false));
  }, [geo.lat, geo.lng]);

  const liveCommodities = ["black_pepper", "cardamom", "turmeric", "nutmeg"];
  const timeOfDay = new Date().getHours() < 12 ? "Morning" : new Date().getHours() < 17 ? "Afternoon" : "Evening";

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20 pb-6 sm:pb-8 min-h-screen">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Farmer</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
            Good {timeOfDay}, {user?.name?.split(" ")[0] || "User"}
          </h1>
        </div>

      </div>

      <Card className="mb-6 overflow-hidden border-border">
        <Link href={`/${locale}/calculator`} className="flex items-center justify-between p-5 bg-gradient-to-r from-amber-500/10 to-amber-600/10 group border-l-4 border-l-amber-500">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Calculator className="w-4 h-4 text-amber-400" />
              <span className="text-amber-400 font-bold text-sm">Profit Analyser</span>
            </div>
            <p className="text-amber-400/70 text-xs">Analyse yield, cost, and profitability for your batch</p>
          </div>
          <div className="w-8 h-8 rounded-full bg-amber-500 text-white flex items-center justify-center group-hover:bg-amber-600 transition-all">
            <ArrowRight className="w-4 h-4" />
          </div>
        </Link>
      </Card>

      <div className="mb-5">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-bold text-foreground">Live Rates</span>
          <Badge variant="outline" className="flex items-center gap-1 text-xs border-primary/30 text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" /> Live
          </Badge>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {liveCommodities.map((sym) => {
            const r = rates[sym];
            const change = changes[sym] ?? 0;
            const isUp = change >= 0;
            const price = r?.price_per_kg;
            const maxPrice = r?.max_price_per_kg;
            const hasBoth = price && maxPrice && Math.abs(maxPrice - price) > 0.01;
            return (
              <Card key={sym} className="p-4 relative overflow-hidden border-border bg-card cursor-pointer" onClick={() => setInsightCommodity(sym)}>
                <div className="flex items-start justify-between mb-2">
                  <span className="text-xs font-semibold text-muted-foreground">{COMMODITY_LABELS[sym] || sym}</span>
                  <span className={`inline-flex items-center gap-0.5 text-xs font-bold ${isUp ? "text-green-400" : "text-red-400"}`}>
                    {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                    {Math.abs(change).toFixed(1)}%
                  </span>
                </div>
                {hasBoth ? (
                  <div className="space-y-0.5">
                    <div className="flex items-baseline gap-1">
                      <span className="text-[10px] font-bold text-amber-500">Best</span>
                      <span className="text-lg font-extrabold text-amber-500">₹{maxPrice?.toFixed(0)}</span>
                      <span className="text-[10px] text-amber-500/70">/kg</span>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-[10px] font-bold text-brand-text">Save</span>
                      <span className="text-sm font-semibold text-brand-text">₹{price?.toFixed(0)}</span>
                      <span className="text-[10px] text-brand-text/70">/kg</span>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-baseline gap-1">
                    <span className="text-[10px] font-bold text-amber-500">Best</span>
                    <span className="text-lg font-extrabold text-amber-500">
                      {price ? `₹${price.toFixed(0)}` : <div className="skeleton h-6 w-16" />}
                    </span>
                    <span className="text-[10px] text-amber-500/70">/kg</span>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </div>

      {/* TODO: Replace with real data from /api/analytics/recommendations */}
      <div className="relative overflow-hidden rounded-2xl bg-card p-6 mb-5 shadow-lg border border-border">
        <div className="absolute top-0 right-0 w-32 h-32 opacity-[0.03] pointer-events-none">
          <Leaf className="w-full h-full text-white" />
        </div>
        <div className="relative">
          <div className="flex items-center gap-2 mb-3">
            <span className="w-2 h-2 rounded-full bg-amber-400" />
            <span className="text-amber-400 font-bold text-sm uppercase tracking-wider">Market Insight</span>
          </div>
          <h3 className="text-xl font-bold text-white mb-1">Price Summary</h3>
          <p className="text-slate-400 text-sm mb-4">Compare current market rates, calculate your best net price, and review nearby buyer bids to make an informed decision.</p>
          <div className="flex flex-wrap gap-3">
            <Link
              href={`/${locale}/calculator`}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 text-white text-sm font-bold rounded-xl hover:from-amber-600 hover:to-amber-700 transition-all shadow-lg shadow-amber-500/20"
            >
              <Calculator className="w-4 h-4" />
              Analyse Profit
            </Link>
            <Link
              href={`/${locale}/analytics`}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white/20 text-white text-sm font-semibold rounded-xl transition-all border border-white/10"
            >
              View Analytics
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-bold text-foreground">Recent Activity</span>
            <Link href={`/${locale}/marketplace`} className="text-sm text-primary hover:text-primary/80 font-semibold">View All</Link>
          </div>
          <Card className="p-6 bg-card border-border">
            {activities.length > 0 ? (
              activities.map((a, i) => (
                <div key={i} className={`flex items-center gap-4 ${i < activities.length - 1 ? 'pb-4 border-b border-border' : ''} ${i > 0 ? 'pt-4' : ''}`}>
                  <div className={`w-10 h-10 rounded-xl ${a.status === 'Active' ? 'bg-primary/10 text-primary' : 'bg-amber-500/10 text-amber-400'} flex items-center justify-center`}>
                    <a.icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1">
                    <div className="text-sm font-bold text-foreground">{a.title}</div>
                    <div className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" /> {a.subtitle}
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold ${a.statusColor === 'primary' ? 'bg-primary/10 text-primary' : 'bg-amber-500/10 text-amber-400'}`}>{a.status}</span>
                </div>
              ))
            ) : (
              <EmptyState
                icon={<Clock className="w-5 h-5" />}
                title="No recent activity"
                description="Start trading to see your activity here."
                className="py-8"
              />
            )}
          </Card>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm font-bold text-foreground">Nearby Traders</span>
            <Badge variant="outline" className="text-xs border-primary/30 text-primary">
              <span className="w-1.5 h-1.5 rounded-full bg-primary mr-1" /> {traders.length} Nearby
            </Badge>
          </div>
          <Card className="p-4 space-y-3 bg-card border-border">
            {tradersLoading ? (
              <div className="space-y-3">
                {[1,2,3].map(i => (
                  <div key={i} className="flex items-center gap-3">
                    <div className="skeleton h-8 w-8 rounded-full" />
                    <div className="flex-1">
                      <div className="skeleton h-3.5 w-3/4 mb-1" />
                      <div className="skeleton h-3 w-2/5" />
                    </div>
                  </div>
                ))}
              </div>
            ) : traders.length > 0 ? (
              traders.slice(0, 5).map((tr: any, i: number) => (
                <div key={tr.bid_id || tr.id || i} className="flex items-start gap-3 pb-3 border-b border-border last:border-b-0 last:pb-0">
                  <Avatar className="w-8 h-8">
                    <AvatarFallback className="bg-primary text-primary-foreground text-xs font-bold">
                      {sanitize(tr.store_name)?.charAt(0) || "T"}
                    </AvatarFallback>
                  </Avatar>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-bold text-foreground truncate">{sanitize(tr.store_name) || "Trader"}</div>
                    <div className="text-xs text-muted-foreground">{tr.distance_km ? `${tr.distance_km} km` : sanitize(tr.zone) || "Kerala"}</div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-semibold text-primary">{sanitize(tr.commodity) || "Spices"}</span>
                    {tr.bid_id && (
                      <button
                        onClick={async () => {
                          try {
                            const { startConversation } = await import("@/lib/chat");
                            const exprId = await startConversation(tr.bid_id, 100);
                            if (exprId) router.push(`/${locale}/messages/inbox/${exprId}`);
                          } catch {
                            // silently fail
                          }
                        }}
                        className="w-7 h-7 rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center hover:bg-amber-500/20 transition-all"
                        title="Chat with trader"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            ) : (
              <EmptyState title="No traders found" description="No traders found near your area yet." />
            )}
          </Card>
        </div>
      </div>

      <div className="mt-10">
        <Suspense fallback={
          <div className="bg-card border border-border rounded-xl p-6">
            <div className="skeleton h-6 w-2/5 mb-1" />
            <div className="skeleton h-4 w-1/4 mb-6" />
            <div className="skeleton h-[300px] rounded-xl" />
          </div>
        }>
          <SpiceRateChart />
        </Suspense>
      </div>

      <PriceInsightModal
        commodity={insightCommodity || ""}
        open={!!insightCommodity}
        onClose={() => setInsightCommodity(null)}
      />
    </div>
  );
}
