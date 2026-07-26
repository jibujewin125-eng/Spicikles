"use client";
import { useAuth } from "@/lib/auth";
import { sanitize } from "@/lib/sanitize";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/emptystate";
import {
  Users, Store, Gavel, TrendingUp, ShieldCheck, Server, Database, Globe, Wifi, CheckCircle, XCircle, RefreshCw,
} from "lucide-react";

interface Trader {
  id: string;
  user_id: string;
  store_name: string;
  verified: boolean;
  zone: string | null;
  created_at: string;
}

export default function AdminPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [health, setHealth] = useState<any>(null);
  const [traders, setTraders] = useState<Trader[]>([]);
  const [tradersLoading, setTradersLoading] = useState(true);
  const [verifying, setVerifying] = useState<string | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user || user.role !== "admin") {
      router.replace("/");
      return;
    }
    loadData();
  }, [user, loading, router]);

  const loadData = () => {
    fetch("/api/admin/stats", { credentials: "include" })
      .then(r => r.json())
      .then(setStats)
      .catch(() => {});

    fetch("/api/admin/health", { credentials: "include" })
      .then(r => r.json())
      .then(setHealth)
      .catch(() => {});

    fetch("/api/admin/traders?verified=false", { credentials: "include" })
      .then(r => r.json())
      .then(d => { setTraders(Array.isArray(d) ? d : []); setTradersLoading(false); })
      .catch(() => setTradersLoading(false));
  };

  const handleVerify = async (traderId: string) => {
    setVerifying(traderId);
    try {
      const res = await fetch(`/api/admin/traders/${traderId}/verify`, {
        method: "PATCH",
        credentials: "include",
      });
      if (res.ok) {
        setTraders(prev => prev.filter(t => t.id !== traderId));
        if (stats) {
          setStats((s: any) => ({
            ...s,
            active_traders: (s.active_traders || 0) + 1,
          }));
        }
      }
    } catch {
    } finally {
      setVerifying(null);
    }
  };

  if (loading || !user || user.role !== "admin") {
    return null;
  }

  const metricCards = [
    { label: "Farmers", value: stats?.active_farmers ?? "—", icon: Users, bg: "bg-primary/10", color: "text-primary" },
    { label: "Traders", value: stats?.active_traders ?? "—", icon: Store, bg: "bg-amber-500/10", color: "text-amber-400" },
    { label: "Total Users", value: stats?.total_users ?? "—", icon: Users, bg: "bg-primary/10", color: "text-primary" },
    { label: "Active Bids", value: stats?.total_trades ?? "—", icon: Gavel, bg: "bg-amber-500/10", color: "text-amber-400" },
  ];

  const systemServices = [
    { name: "API Status", status: health?.api || "Checking...", icon: Server, healthy: health?.api_healthy ?? true },
    { name: "Database", status: health?.database || "Checking...", icon: Database, healthy: health?.database_healthy ?? true },
    { name: "Last Scrape", status: health?.last_scrape ? new Date(health.last_scrape).toLocaleString("en-IN") : "Checking...", icon: Globe, healthy: !!health?.last_scrape },
    { name: "WebSocket", status: "Active", icon: Wifi, healthy: true },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 sm:pt-20 pb-6 sm:pb-8 min-h-screen">
      <div className="flex items-center justify-between mb-6">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">Admin</span>
          </div>
          <h1 className="text-xl font-extrabold text-foreground tracking-tight">Admin Dashboard</h1>
        </div>
        <Button variant="outline" size="sm" onClick={loadData}>
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {metricCards.map((s, i) => {
          const Icon = s.icon;
          return (
            <Card key={i} className="p-5 border-border bg-card">
              <div className="flex items-center justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl ${s.bg} flex items-center justify-center`}>
                  <Icon className={`w-5 h-5 ${s.color}`} />
                </div>
                <span className="text-2xl font-black text-foreground">{s.value}</span>
              </div>
              <div className="text-sm font-medium text-muted-foreground">{s.label}</div>
            </Card>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card className="border-border bg-card overflow-hidden">
          <div className="p-5 pb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary" />
              <h2 className="text-lg font-bold text-foreground">Pending Verifications</h2>
            </div>
            {traders.length > 0 && (
              <Badge variant="outline" className="text-xs border-amber-500/30 text-amber-400">
                {traders.length} pending
              </Badge>
            )}
          </div>
          <div className="px-5 pb-5">
            {tradersLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map(i => (
                  <div key={i} className="flex items-center gap-3 animate-pulse">
                    <div className="w-9 h-9 rounded-full bg-muted/30" />
                    <div className="flex-1">
                      <div className="h-3.5 w-3/4 bg-muted/30 rounded mb-1.5" />
                      <div className="h-3 w-1/2 bg-muted/30 rounded" />
                    </div>
                  </div>
                ))}
              </div>
            ) : traders.length > 0 ? (
              <div className="space-y-2">
                {traders.map((t) => (
                  <div key={t.id} className="flex items-center justify-between p-3 rounded-xl bg-muted/20 border border-border">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-amber-500/10 flex items-center justify-center text-xs font-bold text-amber-400">
                        {sanitize(t.store_name)?.charAt(0) || "T"}
                      </div>
                      <div>
                        <div className="text-sm font-medium text-foreground">{sanitize(t.store_name) || "Unnamed Trader"}</div>
                        <div className="text-xs text-muted-foreground">{t.zone || "No zone"} · Joined {new Date(t.created_at).toLocaleDateString("en-IN")}</div>
                      </div>
                    </div>
                    <Button
                      variant="default"
                      size="sm"
                      disabled={verifying === t.id}
                      onClick={() => handleVerify(t.id)}
                    >
                      {verifying === t.id ? "..." : <><CheckCircle className="w-3.5 h-3.5" /> Approve</>}
                    </Button>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="All clear" description="All traders are verified" />
            )}
          </div>
        </Card>

        <Card className="p-5 border-border bg-card">
          <div className="flex items-center gap-2 mb-4">
            <Server className="w-4 h-4 text-primary" />
            <h2 className="text-lg font-bold text-foreground">System Health</h2>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {systemServices.map((svc, i) => {
              const Icon = svc.icon;
              return (
                <div key={i} className={`p-4 rounded-xl border ${svc.healthy ? "bg-primary/5 border-primary/20" : "bg-amber-500/5 border-amber-500/20"}`}>
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className={`w-4 h-4 ${svc.healthy ? "text-primary" : "text-amber-400"}`} />
                    <span className="text-sm font-semibold text-foreground">{svc.name}</span>
                  </div>
                  <Badge variant={svc.healthy ? "default" : "destructive"} dot>{svc.status}</Badge>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
