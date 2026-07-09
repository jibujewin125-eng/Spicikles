"use client";
import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sparkline } from "@/components/ui/sparkline";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { EmptyState } from "@/components/ui/emptystate";
import { TrendingUp, TrendingDown, BarChart3, DollarSign, Package, Target, ShoppingCart } from "lucide-react";

// TODO: Fetch real data from /api/analytics/overview, /api/analytics/sales
const earningsSparkData: number[] = [];
const priceTrendData: number[] = [];

const stats: { label: string; value: string; change: string; up: boolean; icon: any }[] = [];

const commodityBreakdown: { name: string; revenue: string; share: number; color: string }[] = [];

const marketTrends: { commodity: string; price: string; change: string; up: boolean }[] = [];

const monthlyRevenue: { month: string; value: number }[] = [];

function getPricePath(data: number[]) {
  return data.map((v, i) => { const x = (i / (data.length - 1)) * 300; const y = 110 - (v / 100) * 90; return `${i === 0 ? "M" : "L"} ${x} ${y}`; }).join(" ");
}

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState("overview");
  const maxRevenue = Math.max(...monthlyRevenue.map(m => m.value));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 animate-in">
      <div className="mb-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="w-2 h-2 rounded-full bg-primary live-pulse" />
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">Analytics</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight" style={{ fontFamily: "var(--font-display)" }}>Financial Analytics</h1>
        <p className="text-muted-foreground mt-1 text-sm">Your trading performance at a glance</p>
      </div>

      <Tabs defaultValue="overview" value={activeTab} onValueChange={setActiveTab} className="mb-6">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="sales">Sales</TabsTrigger>
          <TabsTrigger value="trends">Market Trends</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-5 mt-5">
          <Card className="relative overflow-hidden bg-card border-border">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl pointer-events-none" />
            <CardHeader>
              <span className="text-xs text-muted-foreground uppercase tracking-wider font-bold">Total Earnings</span>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-muted-foreground" />
                  <span className="text-3xl font-black text-foreground">₹2,45,000</span>
                </div>
                <span className="text-success font-bold text-sm">+18.6%</span>
              </div>
              <span className="text-xs text-muted-foreground">this month</span>
            </CardHeader>
            <CardContent>
              <div className="h-16">
                {earningsSparkData.length > 0 ? (
                  <Sparkline data={earningsSparkData} width={400} height={64} color="var(--cardamom)" />
                ) : (
                  <div className="h-full flex items-center justify-center">
                    <EmptyState icon={<BarChart3 className="w-5 h-5" />} title="No earnings data" description="Your earnings chart will appear here once you start trading." className="py-4" />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {stats.length > 0 && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {stats.map((stat, i) => (
                <Card key={i} className="p-6 bg-card border-border">
                  <div className="flex items-center justify-between mb-3">
                    <div className="text-xs text-muted-foreground font-bold">{stat.label}</div>
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${stat.up ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                      <stat.icon className="w-4 h-4" />
                    </div>
                  </div>
                  <div className="text-xl font-black text-foreground mb-1">{stat.value}</div>
                  <div className={`text-xs font-bold ${stat.up ? "text-success" : "text-destructive"}`}>{stat.change}</div>
                  <div className="mt-3 h-6">
                    <Sparkline data={[30, 35, 32, 38, 42, 40, 45, 48, 44, 50]} width={80} height={24} color={stat.up ? "var(--cardamom)" : "var(--danger)"} />
                  </div>
                </Card>
              ))}
            </div>
          )}

          <Card className="p-6 bg-card border-border">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-foreground">14-Day Price Trends</h3>
                <p className="text-xs text-muted-foreground mt-0.5">Select a commodity to view trends</p>
              </div>
            </div>
            <div className="h-48 flex items-center justify-center">
              {priceTrendData.length > 0 ? (
                <svg className="w-full h-full" viewBox="0 0 300 120" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="priceGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                      <stop offset="0%" stopColor="var(--cardamom)" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="var(--cardamom)" stopOpacity="0.0" />
                    </linearGradient>
                  </defs>
                  {[20, 50, 80].map((y, i) => (<line key={i} x1="0" y1={y} x2="300" y2={y} stroke="hsl(var(--border))" strokeDasharray="2" />))}
                  <path d={getPricePath(priceTrendData)} fill="none" stroke="var(--cardamom)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  <path d={`${getPricePath(priceTrendData)} L 300,110 L 0,110 Z`} fill="url(#priceGradient)" />
                  <circle cx="295" cy={110 - (priceTrendData[priceTrendData.length - 1] / 100) * 90} r="4" fill="var(--cardamom)" stroke="hsl(var(--background))" strokeWidth="2" />
                </svg>
              ) : (
                <EmptyState icon={<TrendingUp className="w-5 h-5" />} title="No price trends" description="Price trend data will appear here as market data flows in." className="py-8" />
              )}
            </div>
          </Card>

          <div className="grid lg:grid-cols-2 gap-5">
            <Card className="p-6 bg-card border-border">
              <CardHeader>
                <CardTitle className="text-lg font-bold text-foreground">Revenue by Commodity</CardTitle>
              </CardHeader>
              <CardContent>
                {commodityBreakdown.length > 0 ? (
                  <div className="flex items-center gap-6">
                    <div className="relative w-28 h-28 flex-shrink-0">
                      <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                        {commodityBreakdown.map((item, i) => {
                          const prev = commodityBreakdown.slice(0, i).reduce((s, c) => s + c.share, 0);
                          const offset = (prev / 100) * 251.2;
                          const len = (item.share / 100) * 251.2;
                          return (<circle key={i} cx="50" cy="50" r="40" fill="none" stroke={item.color} strokeWidth="12" strokeDasharray={`${len} ${251.2 - len}`} strokeDashoffset={-offset} strokeLinecap="round" />);
                        })}
                      </svg>
                    </div>
                    <div className="flex-1 space-y-2">
                      {commodityBreakdown.map((item, i) => (
                        <div key={i} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color }} />
                            <span className="font-bold text-foreground">{item.name}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-muted-foreground">{item.revenue}</span>
                            <span className="text-xs text-muted-foreground w-8 text-right font-bold">{item.share}%</span>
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
                {monthlyRevenue.length > 0 ? (
                  <div className="h-48 flex items-end gap-1.5">
                    {monthlyRevenue.map((m, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-1">
                        <div className="w-full bg-primary hover:opacity-80 rounded-t transition-all cursor-pointer relative group" style={{ height: `${(m.value / maxRevenue) * 100}%` }}>
                          <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-card border border-border text-foreground text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap shadow-lg font-bold">
                            ₹{(m.value / 1000).toFixed(0)}k
                          </div>
                        </div>
                        <span className="text-xs text-muted-foreground">{m.month}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyState icon={<BarChart3 className="w-5 h-5" />} title="No monthly data" description="Monthly revenue chart will appear here as you complete transactions." className="py-12" />
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="sales" className="space-y-5 mt-5">
          {/* TODO: Fetch real sales stats from /api/analytics/sales */}
          <div className="grid sm:grid-cols-3 gap-4">
            {[
              { label: "This Month", value: "—", change: "—", icon: DollarSign },
              { label: "Last Month", value: "—", change: "—", icon: BarChart3 },
              { label: "Best Month", value: "—", change: "—", icon: TrendingUp },
            ].map((s, i) => (
              <Card key={i} className="p-6 bg-card border-border">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-xs text-muted-foreground font-bold">{s.label}</div>
                  <div className="w-7 h-7 bg-success/10 rounded-lg text-success flex items-center justify-center">
                    <s.icon className="w-3.5 h-3.5" />
                  </div>
                </div>
                <div className="text-xl font-black text-foreground mb-1">{s.value}</div>
                <div className="text-xs font-bold text-muted-foreground">{s.change}</div>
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
        </TabsContent>

        <TabsContent value="trends" className="space-y-5 mt-5">
          {marketTrends.length > 0 ? (
            <div className="grid sm:grid-cols-2 gap-4">
              {marketTrends.map((item, i) => (
                <Card key={i} className="p-4 bg-card border-border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-bold text-foreground">{item.commodity}</span>
                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${item.up ? "bg-success/10 text-success" : "bg-destructive/10 text-destructive"}`}>
                      {item.change}
                    </span>
                  </div>
                  <div className="text-2xl font-black text-foreground">{item.price}<span className="text-xs text-muted-foreground font-normal">/kg</span></div>
                  <div className="mt-2 h-8">
                    {item.up ? (
                      <Sparkline data={[40, 45, 42, 48, 52, 50, 55, 58, 54, 60]} width={120} height={32} color="var(--cardamom)" />
                    ) : (
                      <Sparkline data={[60, 58, 55, 52, 50, 48, 45, 43, 42, 40]} width={120} height={32} color="var(--danger)" />
                    )}
                  </div>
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
