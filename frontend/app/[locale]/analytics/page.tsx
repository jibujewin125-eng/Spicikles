"use client";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkline } from "@/components/ui/sparkline";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/emptystate";
import { StatusPill } from "@/components/ui/StatusPill";
import { TrendingUp, TrendingDown, BarChart3, DollarSign, Package, ShoppingCart, AlertCircle } from "lucide-react";
import { analyticsApi, monthOverMonthChange, AnalyticsOverview, SalesSummary } from "@/lib/analytics";

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function monthLabel(raw: string): string {
  const n = parseInt(raw.replace(/\D+/g, ""), 10);
  return n >= 1 && n <= 12 ? MONTH_NAMES[n - 1] : raw;
}

function SectionError() {
  return (
    <EmptyState
      icon={<AlertCircle className="w-5 h-5" />}
      title="Couldn't load analytics"
      description="Sign in again or try refreshing the page."
      className="py-12"
    />
  );
}

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [overview, setOverview] = useState<AnalyticsOverview | undefined>();
  const [sales, setSales] = useState<SalesSummary | undefined>();
  const [loading, setLoading] = useState(true);
  const [overviewFailed, setOverviewFailed] = useState(false);
  const [salesFailed, setSalesFailed] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      const [ov, sl] = await Promise.allSettled([
        analyticsApi.getOverview(),
        analyticsApi.getSales(),
      ]);
      if (!active) return;
      // Each request is tracked on its own. Treating "both failed" as the only
      // failure case left a state where one request succeeded and the other
      // failed: `overview` stayed undefined, and the loading branch below
      // (`loading || !overview`) kept rendering the skeleton for ever even
      // though every request had settled.
      if (ov.status === "fulfilled") setOverview(ov.value);
      else setOverviewFailed(true);
      if (sl.status === "fulfilled") setSales(sl.value);
      else setSalesFailed(true);
      setLoading(false);
    })();
    return () => { active = false; };
  }, []);

  const change = overview ? monthOverMonthChange(overview.monthly_revenue) : null;
  const maxRevenue = Math.max(...(overview?.monthly_revenue.map((m) => m.value) ?? []));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full bg-primary" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">Analytics</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">Financial Analytics</h1>
        <p className="text-muted-foreground mt-1 text-sm">Your trading performance at a glance</p>
      </div>

      <Tabs defaultValue="overview" value={activeTab} onValueChange={setActiveTab} className="mb-6">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="trends">Market Trends</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-5 mt-5">
          {overviewFailed ? (
            <SectionError />
          ) : loading || !overview ? (
            <>
              <Card className="relative overflow-hidden bg-card border-border">
                <CardHeader>
                  <Skeleton className="h-3 w-28" />
                  <Skeleton className="h-9 w-40" />
                  <Skeleton className="h-3 w-24" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-16 w-full" />
                </CardContent>
              </Card>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((i) => (
                  <Card key={i} className="p-6 bg-card border-border">
                    <Skeleton className="h-4 w-24 mb-3" />
                    <Skeleton className="h-7 w-20 mb-1" />
                    <Skeleton className="h-3 w-16" />
                  </Card>
                ))}
              </div>
              <Card className="p-6 bg-card border-border">
                <Skeleton className="h-5 w-44 mb-1" />
                <Skeleton className="h-3 w-56" />
                <Skeleton className="h-48 w-full mt-4" />
              </Card>
            </>
          ) : (
            <>
              <Card className="relative overflow-hidden bg-card border-border">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl pointer-events-none" />
                <CardHeader>
                  <span className="text-xs text-muted-foreground uppercase tracking-wider font-bold">Total Earnings</span>
                  <div className="flex items-center justify-between min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <DollarSign className="w-5 h-5 text-muted-foreground shrink-0" />
                      <span className="text-2xl sm:text-3xl font-black text-foreground tabular-nums">{overview.total_revenue_formatted}</span>
                    </div>
                    {change !== null && (
                      <span className={`font-bold text-sm inline-flex items-center gap-1 shrink-0 ${change >= 0 ? "text-brand-text" : "text-destructive"}`}>
                        {change >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                        {change >= 0 ? "+" : ""}{change.toFixed(1)}%
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground">this month</span>
                </CardHeader>
                <CardContent>
                  <div className="h-16">
                    {overview.earnings_spark.length > 0 ? (
                      <Sparkline data={overview.earnings_spark} width={400} height={64} color="var(--cardamom)" />
                    ) : (
                      <div className="h-full flex items-center justify-center">
                        <EmptyState icon={<BarChart3 className="w-5 h-5" />} title="No earnings data" description="Your earnings chart will appear here once you start trading." className="py-4" />
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {overview.stats.length > 0 && (
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {overview.stats.map((stat, i) => (
                    <Card key={i} className="p-5 bg-card border-border">
                      <div className="flex items-center justify-between mb-3">
                        <div className="text-xs text-muted-foreground font-bold min-w-0">{stat.label}</div>
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${stat.up ? "bg-success/10 text-brand-text" : "bg-destructive/10 text-destructive"}`}>
                          {i === 0 ? <DollarSign className="w-4 h-4" /> : i === 1 ? <ShoppingCart className="w-4 h-4" /> : i === 2 ? <BarChart3 className="w-4 h-4" /> : <Package className="w-4 h-4" />}
                        </div>
                      </div>
                      <div className="text-xl sm:text-2xl font-bold tabular-nums text-foreground mb-1">{stat.value}</div>
                      <div className="text-xs font-bold text-muted-foreground">{stat.change}</div>
                    </Card>
                  ))}
                </div>
              )}

              <Card className="p-6 bg-card border-border">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-foreground">Price Trends</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">Live market rates per kg</p>
                  </div>
                </div>
                <div className="h-48">
                  {overview.price_trend.length > 0 ? (
                    <Sparkline data={overview.price_trend} width={600} height={190} color="var(--cardamom)" className="w-full h-full" />
                  ) : (
                    <div className="h-full flex items-center justify-center">
                      <EmptyState icon={<TrendingUp className="w-5 h-5" />} title="No price trends" description="Price trend data will appear here as market data flows in." className="py-8" />
                    </div>
                  )}
                </div>
              </Card>

              <div className="grid lg:grid-cols-2 gap-5">
                <Card className="p-6 bg-card border-border">
                  <CardHeader>
                    <CardTitle className="text-lg font-bold text-foreground">Revenue by Commodity</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {overview.commodity_breakdown.length > 0 ? (
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="relative w-28 h-28 shrink-0">
                          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                            {overview.commodity_breakdown.map((item, i) => {
                              const prev = overview.commodity_breakdown.slice(0, i).reduce((s, c) => s + c.share, 0);
                              const offset = (prev / 100) * 251.2;
                              const len = (item.share / 100) * 251.2;
                              return (<circle key={i} cx="50" cy="50" r="40" fill="none" stroke={item.color} strokeWidth="12" strokeDasharray={`${len} ${251.2 - len}`} strokeDashoffset={-offset} strokeLinecap="round" />);
                            })}
                          </svg>
                        </div>
                        <div className="flex-1 min-w-0 space-y-2">
                          {overview.commodity_breakdown.map((item, i) => (
                            <div key={i} className="flex items-center justify-between gap-2 text-sm">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: item.color }} />
                                <span className="font-bold text-foreground truncate">{item.name}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-muted-foreground tabular-nums">{item.revenue}</span>
                                <span className="text-xs text-muted-foreground w-8 text-right font-bold tabular-nums">{item.share}%</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <EmptyState icon={<Package className="w-5 h-5" />} title="No revenue data" description="Revenue breakdown by commodity will appear here." className="py-8" />
                    )}
                  </CardContent>
                </Card>

                <Card className="p-6 bg-card border-border">
                  <CardHeader>
                    <CardTitle className="text-lg font-bold text-foreground">Monthly Revenue</CardTitle>
                  </CardHeader>
                  <CardContent>
                    {overview.monthly_revenue.length > 0 ? (
                      <div className="h-48 flex items-end gap-1.5">
                        {overview.monthly_revenue.map((m, i) => (
                          <div key={i} className="flex-1 flex flex-col items-center gap-1">
                            <div className="w-full bg-primary hover:opacity-80 rounded-t transition-all cursor-pointer relative group" style={{ height: `${(m.value / maxRevenue) * 100}%` }}>
                              <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-card border border-border text-foreground text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-normal min-w-10 max-w-28 text-center shadow-lg font-bold">
                                ₹{(m.value / 1000).toFixed(0)}k
                              </div>
                            </div>
                            <span className="text-xs text-muted-foreground">{monthLabel(m.month)}</span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <EmptyState icon={<BarChart3 className="w-5 h-5" />} title="No monthly data" description="Monthly revenue chart will appear here as you complete transactions." className="py-12" />
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="sales" className="space-y-5 mt-5">
          {salesFailed ? (
            <SectionError />
          ) : loading || !sales ? (
            <div className="grid sm:grid-cols-3 gap-4">
              {[0, 1, 2].map((i) => (
                <Card key={i} className="p-6 bg-card border-border">
                  <Skeleton className="h-4 w-24 mb-2" />
                  <Skeleton className="h-7 w-28 mb-1" />
                  <Skeleton className="h-3 w-16" />
                </Card>
              ))}
            </div>
          ) : (
            <>
              <div className="grid sm:grid-cols-3 gap-4">
                {[
                  { label: "This Month", value: sales.this_month, icon: DollarSign },
                  { label: "Last Month", value: sales.last_month, icon: BarChart3 },
                  { label: "Best Month", value: sales.best_month, icon: TrendingUp },
                ].map((s, i) => (
                  <Card key={i} className="p-6 bg-card border-border">
                    <div className="flex items-center justify-between mb-2">
                      <div className="text-xs text-muted-foreground font-bold">{s.label}</div>
                      <div className="w-7 h-7 bg-success/10 rounded-lg text-brand-text flex items-center justify-center">
                        <s.icon className="w-3.5 h-3.5" />
                      </div>
                    </div>
                    <div className="text-xl font-black text-foreground mb-1">{s.value}</div>
                  </Card>
                ))}
              </div>
              <Card className="p-6 bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg font-bold text-foreground">Sales History</CardTitle>
                </CardHeader>
                <CardContent>
                  <EmptyState icon={<ShoppingCart className="w-5 h-5" />} title="No sales yet" description="Detailed sales history will appear here as you trade." className="py-8" />
                </CardContent>
              </Card>
            </>
          )}
        </TabsContent>

        <TabsContent value="trends" className="space-y-5 mt-5">
          {overviewFailed ? (
            <SectionError />
          ) : loading || !overview ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {[0, 1, 2, 3].map((i) => (
                <Card key={i} className="p-4 bg-card border-border">
                  <Skeleton className="h-4 w-32 mb-2" />
                  <Skeleton className="h-8 w-24 mb-2" />
                  <Skeleton className="h-8 w-full" />
                </Card>
              ))}
            </div>
          ) : overview.market_trends.length > 0 ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {overview.market_trends.map((item, i) => (
                <Card key={i} className="p-4 bg-card border-border">
                  <div className="flex items-center justify-between mb-2 min-w-0">
                    <span className="text-sm font-bold text-foreground truncate min-w-0">{item.commodity}</span>
                    {item.change && item.change !== "+0%" && item.change !== "—" && (
                      <StatusPill className={`shrink-0 ${item.up ? "bg-success/10 text-brand-text" : "bg-destructive/10 text-destructive"}`}>
                        {item.change}
                      </StatusPill>
                    )}
                  </div>
                  <div className="text-2xl font-black text-foreground">{item.price}<span className="text-xs text-muted-foreground font-normal">/kg</span></div>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState icon={<TrendingUp className="w-5 h-5" />} title="No market trends" description="Market trend data will appear here once commodity prices are tracked." className="py-16" />
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
